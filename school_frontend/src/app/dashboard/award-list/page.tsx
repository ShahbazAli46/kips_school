"use client";

import React, { useEffect, useMemo, useState } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import CustomDropdown from "@/components/CustomDropdown";
import { Printer, FileSpreadsheet, Award } from "lucide-react";
import {
  useGetClassesQuery,
  useGetSectionsQuery,
  useGetSubjectsQuery,
  useGetTestCategoriesQuery,
} from "@/store/apiSlice";
import * as XLSX from "xlsx";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";

const TEST_TYPE_OPTIONS = [
  { label: "All Test Types", value: "all" },
  { label: "School Test", value: "school_test" },
  { label: "Class Test", value: "class_test" },
  { label: "Academy Series", value: "academy_series" },
];

const GENDER_OPTIONS = [
  { label: "All Genders", value: "all" },
  { label: "Boys", value: "male" },
  { label: "Girls", value: "female" },
];

function getAuthHeaders() {
  return {
    "Content-Type": "application/json",
    Accept: "application/json",
    Authorization: `Bearer ${localStorage.getItem("token")}`,
  };
}

function formatMarks(value: number | null | undefined): string {
  if (value === null || value === undefined) return "";
  return Number.isInteger(value) ? String(value) : String(value);
}

export default function AwardListPage() {
  const { data: classes = [] } = useGetClassesQuery();
  const { data: sections = [] } = useGetSectionsQuery();
  const { data: subjects = [] } = useGetSubjectsQuery();
  const { data: testCategories = [] } = useGetTestCategoriesQuery();

  const [classId, setClassId] = useState<string>("");
  const [testType, setTestType] = useState<string>("");
  const [sectionId, setSectionId] = useState<string>("all");
  const [gender, setGender] = useState<string>("all");
  const [subjectId, setSubjectId] = useState<string>("all");
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);

  const [tests, setTests] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const availableCategories = useMemo(() => {
    if (!testType) return [];
    if (testType === "all") return testCategories;
    return testCategories.filter((c: any) => c.type === testType);
  }, [testCategories, testType]);

  useEffect(() => {
    setSelectedCategoryIds(availableCategories.map((c: any) => String(c.id)));
  }, [availableCategories]);

  const toggleCategory = (catId: string) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
  };

  const selectedClassObj = classes.find((c: any) => String(c.id) === String(classId));
  const availableSections: any[] =
    selectedClassObj?.sections &&
    Array.isArray(selectedClassObj.sections) &&
    selectedClassObj.sections.length > 0
      ? selectedClassObj.sections
      : sections;

  const selectedSubjectObj = subjects.find((s: any) => String(s.id) === String(subjectId));
  const selectedSectionObj = availableSections.find((s: any) => String(s.id) === String(sectionId));

  const genderLabel = gender === "male" ? "Boys" : gender === "female" ? "Girls" : "";
  const sectionLabel =
    selectedSectionObj && sectionId !== "all" ? selectedSectionObj.name : "All Sections";
  const subjectLabel = selectedSubjectObj?.name || "All Subjects";
  const classNameLabel = (selectedClassObj?.name || "").toUpperCase();

  useEffect(() => {
    if (!classId || !testType) {
      setTests([]);
      setStudents([]);
      setError("");
      return;
    }

    let cancelled = false;
    const fetchAwardList = async () => {
      setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams({
          academy_class_id: classId,
          test_type: testType || "all",
        });
        if (sectionId && sectionId !== "all") params.set("section_id", sectionId);
        if (gender && gender !== "all") params.set("gender", gender);
        if (subjectId && subjectId !== "all") params.set("subject_id", subjectId);
        if (availableCategories.length > 0) {
          params.set(
            "test_category_ids",
            selectedCategoryIds.length > 0 ? selectedCategoryIds.join(",") : "none"
          );
        }

        const res = await fetch(`${API}/results/award-list?${params.toString()}`, {
          headers: getAuthHeaders(),
        });
        const data = await res.json();
        if (cancelled) return;

        if (!res.ok) {
          throw new Error(data.message || "Failed to load award list.");
        }

        setTests(Array.isArray(data.tests) ? data.tests : []);
        setStudents(Array.isArray(data.students) ? data.students : []);
      } catch (err: any) {
        if (!cancelled) {
          setError(err.message || "Failed to load award list.");
          setTests([]);
          setStudents([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchAwardList();
    return () => {
      cancelled = true;
    };
  }, [
    classId,
    testType,
    sectionId,
    gender,
    subjectId,
    selectedCategoryIds,
    availableCategories.length,
  ]);

  const getTestColumnLabel = (test: any) => {
    if (subjectId !== "all") {
      return test.title;
    }
    return test.subject_name ? `${test.subject_name} - ${test.title}` : test.title;
  };

  const handleExportExcel = () => {
    if (!classId || students.length === 0) return;

    const testHeaders = tests.map((t) => `${getTestColumnLabel(t)} (${formatMarks(t.total_marks)})`);
    const baseCols = 5;
    const totalCols = Math.max(11, baseCols + testHeaders.length);
    const lastColIdx = totalCols - 1;

    const sheetTabName = (selectedClassObj?.name || "Award List").slice(0, 31);

    // Format matches "Award List Grade 1 to 7.xlsx"
    const aoa: any[][] = [
      ["KIPS SCHOOL CHUNIAN CAMPUS"],
      [
        "Topper's First Choice | Opposite Shell Pump Changa Manga Road, Chunian | 0300 39 39 581",
      ],
      ["AWARD SHEET"],
      [
        "SESSION:",
        "",
        "Session 2026-2027",
        "CLASS:",
        classNameLabel,
        "SECTION:",
        "",
        "",
        "",
        sectionLabel,
      ],
      ["STUDENTS:", "", students.length, "DATE:", "", `SUBJECT: ${subjectLabel}`],
      ["SR.NO", "ROLL NO", "STUDENT NAME", "FATHER NAME", "SECTION", ...testHeaders],
    ];

    students.forEach((s, idx) => {
      const markCells = tests.map((t) => {
        const m = s.marks?.[t.id];
        if (!m) return "";
        if (m.is_absent) return "A";
        return m.obtained_marks !== null && m.obtained_marks !== undefined ? m.obtained_marks : "";
      });
      aoa.push([
        idx + 1,
        s.roll_no,
        s.name,
        s.father_name || "",
        s.section || "-",
        ...markCells,
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: lastColIdx } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: lastColIdx } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: lastColIdx } },
      { s: { r: 3, c: 5 }, e: { r: 3, c: 8 } },
      { s: { r: 4, c: 0 }, e: { r: 4, c: 1 } },
      { s: { r: 4, c: 5 }, e: { r: 4, c: lastColIdx } },
    ];
    ws["!cols"] = [
      { wch: 8 },
      { wch: 10 },
      { wch: 26 },
      { wch: 26 },
      { wch: 22 },
      ...Array.from({ length: Math.max(6, testHeaders.length) }, () => ({ wch: 14 })),
    ];

    // Summary sheet matching Sheet 1 ("Summary") of "Award List Grade 1 to 7.xlsx"
    const summaryAoa: any[][] = [
      ["Class", "Total Students"],
      [selectedClassObj?.name || sheetTabName, students.length],
      ["TOTAL", students.length],
    ];
    const summaryWs = XLSX.utils.aoa_to_sheet(summaryAoa);
    summaryWs["!cols"] = [{ wch: 24 }, { wch: 16 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, summaryWs, "Summary");
    XLSX.utils.book_append_sheet(wb, ws, sheetTabName);
    const fileName = `Award_List_${selectedClassObj?.name || "Class"}_${genderLabel || "All"}.xlsx`.replace(
      /\s+/g,
      "_"
    );
    XLSX.writeFile(wb, fileName);
  };

  return (
    <DashboardLayout>
      <style>{`
        .award-cat-checkbox {
          accent-color: #1F3864;
          inline-size: 1.15rem;
          block-size: 1.15rem;
        }
        @media print {
          .no-print { display: none !important; }
          html, body {
            background: #fff !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          @page { size: A4 landscape; margin: 4mm; }
          .award-sheet-card {
            display: block !important;
            box-shadow: none !important;
            border: none !important;
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
            overflow: visible !important;
          }
          .award-table-wrapper {
            display: block !important;
            max-height: none !important;
            height: auto !important;
            overflow: visible !important;
          }
          table { font-size: 9.5px !important; width: 100% !important; border-collapse: collapse !important; }
          thead { display: table-header-group !important; position: static !important; }
          tbody { display: table-row-group !important; }
          tr { break-inside: avoid; page-break-inside: avoid; }
          th, td {
            border: 1px solid #444 !important;
            padding: 2.5px 4px !important;
            white-space: normal !important;
          }
        }
      `}</style>

      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print">
        <div>
          <h2 className="text-2xl font-bold text-[#1F3864] flex items-center gap-2">
            <Award className="w-6 h-6 text-[#1F3864]" />
            Award List
          </h2>
          <p className="text-sm mt-1 text-gray-600">
            Auto-generated award sheet with filled marks from Marks Entry, formatted to match the
            KIPS Award List Excel template.
          </p>
        </div>

        {classId && testType && students.length > 0 && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#1F3864] hover:bg-[#16294a] text-white shadow-sm transition-colors"
            >
              <Printer className="w-4 h-4" />
              Print Award List
            </button>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200 mb-6 no-print">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label className="block text-xs font-bold text-[#1F3864] uppercase tracking-wide mb-1.5">
              Class
            </label>
            <CustomDropdown
              name="class"
              value={classId}
              onChange={(_, val) => {
                setClassId(String(val));
                setSectionId("all");
              }}
              placeholder="Select Class"
              options={classes.map((c: any) => ({ label: c.name, value: String(c.id) }))}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1F3864] uppercase tracking-wide mb-1.5">
              Test Type
            </label>
            <CustomDropdown
              name="testType"
              value={testType}
              onChange={(_, val) => setTestType(String(val))}
              placeholder="Select Test Type"
              options={TEST_TYPE_OPTIONS}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1F3864] uppercase tracking-wide mb-1.5">
              Section
            </label>
            <CustomDropdown
              name="section"
              value={sectionId}
              onChange={(_, val) => setSectionId(String(val))}
              placeholder="All Sections"
              options={[
                { label: "All Sections", value: "all" },
                ...availableSections.map((s: any) => ({ label: s.name, value: String(s.id) })),
              ]}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1F3864] uppercase tracking-wide mb-1.5">
              Gender
            </label>
            <CustomDropdown
              name="gender"
              value={gender}
              onChange={(_, val) => setGender(String(val))}
              placeholder="All Genders"
              options={GENDER_OPTIONS}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1F3864] uppercase tracking-wide mb-1.5">
              Subject
            </label>
            <CustomDropdown
              name="subject"
              value={subjectId}
              onChange={(_, val) => setSubjectId(String(val))}
              placeholder="All Subjects"
              options={[
                { label: "All Subjects", value: "all" },
                ...subjects.map((s: any) => ({ label: s.name, value: String(s.id) })),
              ]}
            />
          </div>
        </div>

        {availableCategories.length > 0 && (
          <fieldset className="mt-4 pt-4 border-t border-gray-200">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <legend className="text-xs font-bold text-[#1F3864] uppercase tracking-wide">
                Test Categories
              </legend>
              <div className="flex items-center gap-3 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedCategoryIds(availableCategories.map((c: any) => String(c.id)))
                  }
                  className="text-[#1F3864] hover:underline"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCategoryIds([])}
                  className="text-gray-500 hover:text-gray-800 underline"
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {availableCategories.map((cat: any) => {
                const catId = String(cat.id);
                const isChecked = selectedCategoryIds.includes(catId);
                const inputId = `award-cat-${catId}`;
                return (
                  <label
                    key={catId}
                    htmlFor={inputId}
                    className={`inline-flex items-center gap-2 min-h-[40px] px-3.5 py-1.5 rounded-xl border text-sm font-semibold cursor-pointer transition-colors select-none ${
                      isChecked
                        ? "bg-slate-50 border-[#1F3864] text-[#1F3864]"
                        : "bg-gray-50/70 border-gray-200 text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    <input
                      id={inputId}
                      type="checkbox"
                      name="test_categories"
                      value={catId}
                      checked={isChecked}
                      onChange={() => toggleCategory(catId)}
                      className="award-cat-checkbox cursor-pointer rounded"
                    />
                    <span>{cat.name}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}
      </div>

      {/* Content */}
      {!classId || !testType ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12 text-center text-gray-600 font-medium">
          Please select a <strong>Class</strong> and <strong>Test Type</strong> above to generate
          the Award List.
        </div>
      ) : loading ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12 text-center text-[#1F3864] font-medium animate-pulse">
          Generating Award List...
        </div>
      ) : error ? (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-6 text-center font-medium"
        >
          {error}
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 award-sheet-card">
          {/* Header matching Award List Grade 1 to 7.xlsx */}
          <div className="border border-gray-300 rounded-t-lg overflow-hidden mb-0">
            <div className="bg-[#1F3864] text-white text-center py-2.5 px-4 font-black text-base sm:text-lg tracking-wide">
              KIPS SCHOOL CHUNIAN CAMPUS
            </div>
            <div className="bg-[#f8fafc] text-gray-700 text-center py-1.5 px-4 text-xs sm:text-sm font-medium border-t border-gray-300">
              Topper&apos;s First Choice | Opposite Shell Pump Changa Manga Road, Chunian | 0300 39
              39 581
            </div>
            <div className="bg-[#E5E7EB] text-gray-900 text-center py-1.5 px-4 font-bold text-sm sm:text-base tracking-wider border-t border-gray-300">
              AWARD SHEET
            </div>
            <div className="bg-white text-gray-900 py-2 px-4 text-xs sm:text-sm font-semibold border-t border-gray-300 grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <span className="text-gray-500">SESSION:</span> Session 2026-2027
              </div>
              <div className="sm:text-center">
                <span className="text-gray-500">CLASS:</span> {classNameLabel}
              </div>
              <div className="sm:text-right">
                <span className="text-gray-500">SECTION:</span> {sectionLabel}
                {genderLabel ? ` (${genderLabel})` : ""}
              </div>
            </div>
            <div className="bg-white text-gray-900 py-2 px-4 text-xs sm:text-sm font-semibold border-t border-gray-300 grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <span className="text-gray-500">STUDENTS:</span> {students.length}
              </div>
              <div className="sm:text-center">
                <span className="text-gray-500">DATE:</span> ______________
              </div>
              <div className="sm:text-right">
                <span className="text-gray-500">SUBJECT:</span> {subjectLabel}
              </div>
            </div>
          </div>

          {tests.length === 0 && (
            <div className="bg-amber-50 border-x border-b border-amber-200 text-amber-800 px-4 py-2.5 text-xs sm:text-sm font-medium no-print">
              No tests found for the selected filters. Create tests and enter marks in Marks Entry
              to populate test columns.
            </div>
          )}

          <div
            tabIndex={0}
            role="region"
            aria-labelledby="award-list-caption"
            className="overflow-auto max-h-[70vh] border-x border-b border-gray-300 rounded-b-lg award-table-wrapper"
          >
            <table className="w-full text-left border-collapse text-sm">
              <caption id="award-list-caption" className="sr-only">
                {classNameLabel} Award Sheet
              </caption>
              <thead className="sticky top-0 z-10 bg-[#E5E7EB] text-gray-900">
                <tr>
                  <th
                    scope="col"
                    className="border border-gray-300 px-3 py-2.5 font-bold text-center w-16"
                  >
                    SR.NO
                  </th>
                  <th
                    scope="col"
                    className="border border-gray-300 px-3 py-2.5 font-bold text-center whitespace-nowrap"
                  >
                    ROLL NO
                  </th>
                  <th
                    scope="col"
                    className="border border-gray-300 px-3 py-2.5 font-bold whitespace-nowrap"
                  >
                    STUDENT NAME
                  </th>
                  <th
                    scope="col"
                    className="border border-gray-300 px-3 py-2.5 font-bold whitespace-nowrap"
                  >
                    FATHER NAME
                  </th>
                  <th
                    scope="col"
                    className="border border-gray-300 px-3 py-2.5 font-bold whitespace-nowrap"
                  >
                    SECTION
                  </th>
                  {tests.map((test) => (
                    <th
                      key={test.id}
                      scope="col"
                      className="border border-gray-300 px-3 py-2.5 font-bold text-center whitespace-nowrap"
                      title={`${test.subject_name ? test.subject_name + " - " : ""}${
                        test.title
                      } (Max: ${formatMarks(test.total_marks)})`}
                    >
                      <div>{getTestColumnLabel(test)}</div>
                      <div className="text-[11px] font-semibold text-[#1F3864]">
                        ({formatMarks(test.total_marks)})
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {students.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5 + tests.length}
                      className="border border-gray-300 px-4 py-8 text-center text-gray-500 font-medium"
                    >
                      No active students found matching the selected filters.
                    </td>
                  </tr>
                ) : (
                  students.map((student, idx) => (
                    <tr key={student.id} className="hover:bg-slate-50 transition-colors">
                      <td className="border border-gray-300 px-3 py-2 text-center font-medium text-gray-700">
                        {idx + 1}
                      </td>
                      <td className="border border-gray-300 px-3 py-2 text-center font-mono text-xs whitespace-nowrap font-bold text-gray-900">
                        {student.roll_no}
                      </td>
                      <td className="border border-gray-300 px-3 py-2 font-semibold text-gray-900 whitespace-nowrap">
                        {student.name}
                      </td>
                      <td className="border border-gray-300 px-3 py-2 text-gray-700 whitespace-nowrap">
                        {student.father_name || "-"}
                      </td>
                      <td className="border border-gray-300 px-3 py-2 text-gray-800 whitespace-nowrap">
                        {student.section || "-"}
                      </td>
                      {tests.map((test) => {
                        const mark = student.marks?.[test.id];
                        return (
                          <td
                            key={test.id}
                            className="border border-gray-300 px-3 py-2 text-center font-semibold"
                          >
                            {!mark ? (
                              <span className="text-gray-300">-</span>
                            ) : mark.is_absent ? (
                              <span className="text-red-600 font-bold">A</span>
                            ) : mark.obtained_marks !== null && mark.obtained_marks !== undefined ? (
                              <span className="text-gray-900">
                                {formatMarks(mark.obtained_marks)}
                              </span>
                            ) : (
                              <span className="text-gray-300">-</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
