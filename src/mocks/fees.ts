import { annualFees, classes, years } from "@/lib/finance";
import {
  makeSchedule,
  type Category,
  type Structure,
} from "@/features/fees/model";
export const seedCategories: Category[] = [
  ["tuition", "Tuition Fee"],
  ["admission", "Admission Fee"],
  ["annual", "Annual Fee"],
  ["transport", "Transport Fee"],
  ["books", "Books & Stationery"],
  ["uniform", "Uniform Fee"],
  ["activity", "Activity Fee"],
  ["other", "Other Fees"],
].map(([id, name]) => ({ id, name, description: "", active: true }));
export const seedStructures: Structure[] = years.flatMap((year) =>
  classes.map((grade, i) => {
    const amount = Math.round(annualFees[i] * (year === years[0] ? 1 : 0.95)),
      start = year.slice(0, 4),
      id = start + "-" + grade;
    return {
      id,
      family: id,
      version: 1,
      year,
      grades: [grade],
      name: grade + " Annual Fees",
      description: "",
      status: year === years[0] && i >= 12 ? "Archived" : "Active",
      effective: start + "-04-01",
      updated: start + "-06-01",
      author: "Arun S",
      reason: "Opening fee configuration",
      plan: "Term-wise payment",
      components: [
        {
          category: "tuition",
          amount: amount - 500000,
          optional: false,
          due: "",
        },
        { category: "annual", amount: 500000, optional: false, due: "" },
        {
          category: "transport",
          amount: 1200000,
          optional: true,
          due: start + "-08-10",
        },
      ],
      schedule: makeSchedule(year, 3, amount, "Term-wise payment"),
    };
  }),
);
