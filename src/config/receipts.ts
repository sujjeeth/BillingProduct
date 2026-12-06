export const receiptSettings = {
  school: "Greenwood School",
  address: "14 Campus Road, Bengaluru 560001",
  email: "accounts@greenwood.example",
  paper: "A5" as "A5" | "A4",
  note: "Please quote the receipt number when contacting the accounts office.",
  deliveryLimit: 3,
  template: (student: string, amount: string, ref: string) =>
    "Dear Parent, Greenwood School has recorded a fee payment of " +
    amount +
    " for " +
    student +
    ". Please find the attached fee receipt " +
    ref +
    ". Thank you.",
};
