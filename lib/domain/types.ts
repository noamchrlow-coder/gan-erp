export type UserRole =
  | 'parent'
  | 'treasurer'
  | 'volunteer_coord'
  | 'shift_manager'
  | 'procurement_lead'
  | 'staff'
  | 'admin';

export type VolunteerStatus = 'pending' | 'approved' | 'rejected' | 'auto_approved';

export interface Household {
  id: string;
  name: string;
  parentNames: string;
  childName: string;
  phone: string;
  email: string;
  monthlyTuitionBase: number; // שכר לימוד חודשי בסיסי בשקלים
  rolloverHoursFromPrevMonth: number; // יתרת שעות שגלשה מהחודש הקודם
}

export interface VolunteerLog {
  id: string;
  householdId: string;
  volunteerName: string;
  monthKey: string; // פורמט YYYY-MM, למשל "2026-12"
  date: string; // פורמט YYYY-MM-DD
  hours: number;
  category: 'shift' | 'maintenance' | 'kitchen' | 'event' | 'admin';
  description: string;
  isPassiveEligible: boolean; // האם זכאי לאישור פסיבי אוטומטי
  passiveExpiresAt: string; // מועד תפוגה לאישור פסיבי (ISO string)
  status: VolunteerStatus;
  reviewedBy?: string;
  reviewedAt?: string;
}

export type PaymentStatus = 'paid' | 'pending_verification' | 'partial' | 'overdue';

export interface TuitionRecord {
  id: string;
  householdId: string;
  monthKey: string; // YYYY-MM
  baseAmount: number;
  volunteerDiscountAmount: number;
  finalAmountDue: number;
  amountPaid: number;
  paymentStatus: PaymentStatus;
  proofFileName?: string;
  proofUploadedAt?: string;
  notes?: string;
}

export interface PettyCashReceipt {
  id: string;
  submittedBy: string;
  householdId?: string;
  date: string;
  amount: number;
  merchant: string;
  category: 'kitchen' | 'supplies' | 'maintenance' | 'activity';
  description: string;
  receiptUrlOrName: string;
  status: 'pending' | 'approved' | 'reimbursed';
}

export type ShiftType = 'morning' | 'afternoon' | 'special';

export interface ShiftSlot {
  id: string;
  date: string; // YYYY-MM-DD
  shiftType: ShiftType;
  title: string;
  requiredParents: number;
  assignedParentNames: string[];
  assignedHouseholdIds: string[];
  staffLeadName: string;
  notes?: string;
}

export type KitchenStockStatus = 'in_stock' | 'low' | 'out_of_stock';

export interface KitchenItem {
  id: string;
  name: string;
  category: 'dry' | 'dairy' | 'produce' | 'frozen' | 'cleaning';
  unit: string;
  quantityOnHand: number;
  minThreshold: number;
  status: KitchenStockStatus;
  lastUpdated: string;
}

export interface RecipeItem {
  id: string;
  title: string;
  mealType: 'breakfast' | 'lunch' | 'snack';
  servings: number;
  ingredients: {
    name: string;
    quantity: string;
    kitchenItemId?: string;
  }[];
  allergens: string[];
  notes?: string;
}

export interface BudgetLine {
  id: string;
  code: string;
  title: string;
  category: 'salaries' | 'rent_utilities' | 'food_kitchen' | 'activities' | 'reserve';
  annualBudget: number;
  plannedToDate: number;
  actualSpentToDate: number;
  bankVerifiedBalance?: number;
}