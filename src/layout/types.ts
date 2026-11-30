export interface NavItem {
  label: string;
  path: string;
  icon: React.ReactNode;
  adminOnly?: boolean;
  children?: NavItem[];
  onClick?: () => void;
  badge?: number; // Count shown next to the label (hidden when 0)
}
