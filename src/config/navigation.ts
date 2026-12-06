import {
  LayoutDashboard,
  UsersRound,
  Layers3,
  WalletCards,
  BookOpenText,
  ReceiptText,
  MessageCircle,
  ContactRound,
  ScrollText,
  ClipboardList,
  Store,
  Landmark,
  CalendarCheck2,
  ChartNoAxesCombined,
  ShieldCheck,
  History,
  Settings2,
  type LucideIcon,
} from "lucide-react";
export interface NavItem {
  label: string;
  slug: string;
  icon: LucideIcon;
}
export const groups: { label: string; items: NavItem[] }[] = [
  {
    label: "Overview",
    items: [{ label: "Dashboard", slug: "dashboard", icon: LayoutDashboard }],
  },
  {
    label: "Students & fees",
    items: [
      { label: "Students", slug: "students", icon: UsersRound },
      { label: "Fee Structure", slug: "fee-structure", icon: Layers3 },
      { label: "Collect Fees", slug: "collect-fees", icon: WalletCards },
      { label: "Fee Ledger", slug: "fee-ledger", icon: BookOpenText },
      { label: "Receipts", slug: "receipts", icon: ReceiptText },
      { label: "WhatsApp Logs", slug: "whatsapp-logs", icon: MessageCircle },
    ],
  },
  {
    label: "Salary & expenditure",
    items: [
      { label: "Employee Register", slug: "employees", icon: ContactRound },
      { label: "Salary Ledger", slug: "salary-ledger", icon: ScrollText },
      {
        label: "Expenditure Register",
        slug: "expenditure",
        icon: ClipboardList,
      },
      { label: "Vendors & Payables", slug: "vendors", icon: Store },
    ],
  },
  {
    label: "Daily operations",
    items: [
      { label: "Cash & Bank Balances", slug: "cash-bank", icon: Landmark },
      { label: "Daily Closing", slug: "daily-closing", icon: CalendarCheck2 },
    ],
  },
  {
    label: "Reporting",
    items: [{ label: "Reports", slug: "reports", icon: ChartNoAxesCombined }],
  },
  {
    label: "Administration",
    items: [
      { label: "Staff & Access", slug: "staff-access", icon: ShieldCheck },
      { label: "Audit Logs", slug: "audit-logs", icon: History },
      { label: "Settings", slug: "settings", icon: Settings2 },
    ],
  },
];
export const navItems = groups.flatMap((g) => g.items);
