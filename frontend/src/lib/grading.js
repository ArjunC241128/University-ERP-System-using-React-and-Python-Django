/** Same 4.00 scale as the backend (academics/grading.py), used for the live grade in mark entry. */
const SCALE = [
  [80, "A+", 4.0],
  [75, "A", 3.75],
  [70, "A-", 3.5],
  [65, "B+", 3.25],
  [60, "B", 3.0],
  [55, "B-", 2.75],
  [50, "C+", 2.5],
  [45, "C", 2.25],
  [40, "D", 2.0],
  [0, "F", 0.0],
];

export function gradeFor(marks) {
  if (marks === "" || marks === null || marks === undefined || Number.isNaN(Number(marks))) {
    return { letter: "", point: null };
  }
  const m = Number(marks);
  const [, letter, point] = SCALE.find(([min]) => m >= min) || SCALE[SCALE.length - 1];
  return { letter, point };
}

export const gradeTone = (letter) =>
  !letter ? "neutral" : letter === "F" ? "danger" : letter.startsWith("A") ? "success" : letter.startsWith("B") ? "info" : "warning";
