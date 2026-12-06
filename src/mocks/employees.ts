import type { Employee, Profile } from "@/features/employees/model";
const staff = [
  ["Priya Raman", "Teacher", "Mathematics", 32000],
  ["Karthik Kumar", "Teacher", "Science", 35000],
  ["Meena S", "Office Assistant", "Administration", 18000],
  ["Meena Joseph", "Accounts assistant", "Accounts", 26500],
  ["Rajesh M", "Bus Driver", "Transport", null],
  ["Lakshmi R", "Librarian", "Library", 24000],
  ["Anitha Nair", "Senior Teacher", "Languages", 38200],
  ["Dev Menon", "Teacher", "Humanities", 33500],
  ["Farah Ali", "Teacher", "Arts", 31000],
  ["Vijay Rao", "Sports Instructor", "Physical Education", 29000],
  ["Suma R", "Office Coordinator", "Administration", 25000],
  ["Joseph Mathew", "Technician", "Facilities", 21000],
  ["Deepa Iyer", "Teacher", "Science", 36000],
  ["Ravi Prasad", "Teacher", "Mathematics", null],
  ["Nila Thomas", "Teacher", "Languages", 32500],
  ["Asha Devi", "Accounts clerk", "Accounts", 22500],
  ["Arjun N", "Transport Coordinator", "Transport", 28500],
  ["Tara Sen", "Teacher", "Humanities", 34000],
  ["Ritu Paul", "Teacher", "Arts", 26000],
  ["Mohan B", "Maintenance Assistant", "Facilities", 19500],
] as const;
export function seedEmployees(): Employee[] {
  return staff.map(([name, designation, department, rupees], i) => {
    const id = "EMP-" + String(i + 1).padStart(3, "0"),
      joined = "2023-06-01",
      category: Profile["category"] = [
        "Administration",
        "Accounts",
        "Facilities",
        "Transport",
        "Library",
      ].includes(department)
        ? "Non-Teaching"
        : "Teaching";
    return {
      id,
      name,
      designation,
      department,
      category,
      type: i === 8 ? "Part-time" : i === 4 ? "Contract" : "Full-time",
      joined,
      mobile: "987650" + String(1000 + i),
      email: "",
      notes: "",
      version: 1,
      salaries:
        rupees === null
          ? []
          : [
              {
                id: id + "-S1",
                effective: joined,
                earnings: [
                  { name: "Basic salary", amount: (rupees - 4000) * 100 },
                  { name: "Recurring allowance", amount: 400000 },
                ],
                deductions: [],
                reason: "Opening configuration",
                operator: "Opening register",
              },
            ],
      employment:
        i === 5 || i === 19
          ? [
              {
                date: "2025-08-31",
                active: false,
                reason: "Contract completed",
                notes: "",
              },
            ]
          : [],
      payments: [],
      documents: [],
      activity: [],
      preference: undefined,
    };
  });
}
