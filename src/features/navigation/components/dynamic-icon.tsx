import React from "react";
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  FileBarChart,
  Settings,
  HelpCircle,
  Wallet,
  PiggyBank,
  Coins,
  Award,
  BookOpen,
  Landmark,
  Receipt,
  CheckCircle2,
  BookMarked,
  FileCheck2,
  ArrowDownToLine,
  BadgeCheck,
  UserCheck,
  Building2,
  Network,
  Briefcase,
  GitBranch,
  Layers,
  Percent,
  Calculator,
  SlidersHorizontal,
  TrendingUp,
  ScrollText,
  Scale,
  BarChart3,
  PieChart,
  ListTree,
  LucideProps,
} from "lucide-react";

interface DynamicIconProps extends LucideProps {
  name: string;
}

export function DynamicIcon({ name, ...props }: DynamicIconProps) {
  switch (name) {
    case "LayoutDashboard":
      return <LayoutDashboard {...props} />;
    case "Wallet":
      return <Wallet {...props} />;
    case "PiggyBank":
      return <PiggyBank {...props} />;
    case "Coins":
      return <Coins {...props} />;
    case "Award":
      return <Award {...props} />;
    case "BookOpen":
      return <BookOpen {...props} />;
    case "Landmark":
      return <Landmark {...props} />;
    case "Receipt":
      return <Receipt {...props} />;
    case "CheckCircle2":
      return <CheckCircle2 {...props} />;
    case "BookMarked":
      return <BookMarked {...props} />;
    case "FileCheck2":
      return <FileCheck2 {...props} />;
    case "ArrowDownToLine":
      return <ArrowDownToLine {...props} />;
    case "BadgeCheck":
      return <BadgeCheck {...props} />;
    case "UserCheck":
      return <UserCheck {...props} />;
    case "Building2":
      return <Building2 {...props} />;
    case "Network":
      return <Network {...props} />;
    case "Briefcase":
      return <Briefcase {...props} />;
    case "GitBranch":
      return <GitBranch {...props} />;
    case "Layers":
      return <Layers {...props} />;
    case "Percent":
      return <Percent {...props} />;
    case "Calculator":
      return <Calculator {...props} />;
    case "SlidersHorizontal":
      return <SlidersHorizontal {...props} />;
    case "TrendingUp":
      return <TrendingUp {...props} />;
    case "ScrollText":
      return <ScrollText {...props} />;
    case "Scale":
      return <Scale {...props} />;
    case "BarChart3":
      return <BarChart3 {...props} />;
    case "PieChart":
      return <PieChart {...props} />;
    case "ListTree":
      return <ListTree {...props} />;
    case "Users":
      return <Users {...props} />;
    case "ShieldCheck":
      return <ShieldCheck {...props} />;
    case "FileBarChart":
      return <FileBarChart {...props} />;
    case "Settings":
      return <Settings {...props} />;
    default:
      return <HelpCircle {...props} />;
  }
}
