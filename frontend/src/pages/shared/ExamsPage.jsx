import ResourcePage from "../../components/ResourcePage";
import { examColumns } from "../admin/AdminPages";

/** Read-only exam timetable for students and faculty (the API already limits it to their own sections). */
export default function ExamsPage() {
  return (
    <ResourcePage
      title="Exam Schedule"
      subtitle="Quizzes, midterms and finals for your courses."
      endpoint="/exams/"
      itemName="exam"
      canCreate={false}
      canEdit={false}
      canDelete={false}
      searchPlaceholder="Search by course or room…"
      filters={[
        { name: "upcoming", label: "All exams", options: [{ value: "1", label: "Upcoming only" }] },
        { name: "type", label: "All types", options: [{ value: "quiz", label: "Quiz" }, { value: "midterm", label: "Midterm" }, { value: "final", label: "Final" }] },
      ]}
      columns={examColumns}
    />
  );
}
