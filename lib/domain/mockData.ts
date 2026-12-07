import {
    BudgetLine,
    Household,
    KitchenItem,
    PettyCashReceipt,
    RecipeItem,
    ShiftSlot,
    TuitionRecord,
    VolunteerLog,
  } from './types';
  
  export const CURRENT_MONTH_KEY = '2026-12';
  export const BASE_MONTHLY_TUITION = 4850;
  export const TARGET_HOUSEHOLDS_COUNT = 31;
  
  const FEATURED_HOUSEHOLDS: Household[] = [
    {
      id: 'hh-1',
      name: 'משפחת כהן',
      parentNames: 'דנה ויוסי כהן',
      childName: 'אורי כהן',
      phone: '050-5551101',
      email: 'dana.cohen@example.com',
      monthlyTuitionBase: BASE_MONTHLY_TUITION,
      rolloverHoursFromPrevMonth: 4,
    },
    {
      id: 'hh-2',
      name: 'משפחת לוי',
      parentNames: 'מיכל ואלון לוי',
      childName: 'נועה לוי',
      phone: '052-5552202',
      email: 'michal.levy@example.com',
      monthlyTuitionBase: BASE_MONTHLY_TUITION,
      rolloverHoursFromPrevMonth: 12,
    },
    {
      id: 'hh-3',
      name: 'משפחת מזרחי',
      parentNames: 'תמר ועומר מזרחי',
      childName: 'ליאם מזרחי',
      phone: '054-5553303',
      email: 'tamar.mizrahi@example.com',
      monthlyTuitionBase: BASE_MONTHLY_TUITION,
      rolloverHoursFromPrevMonth: 0,
    },
    {
      id: 'hh-4',
      name: 'משפחת אברהם',
      parentNames: 'שירה ורון אברהם',
      childName: 'מיה אברהם',
      phone: '053-5554404',
      email: 'shira.avraham@example.com',
      monthlyTuitionBase: BASE_MONTHLY_TUITION,
      rolloverHoursFromPrevMonth: 8,
    },
  ];
  
  const ADDITIONAL_HOUSEHOLDS: Household[] = Array.from(
    { length: TARGET_HOUSEHOLDS_COUNT - FEATURED_HOUSEHOLDS.length },
    (_, idx) => {
      const num = idx + FEATURED_HOUSEHOLDS.length + 1;
      const rollover = num % 5 === 0 ? 10 : num % 3 === 0 ? 5 : 0;
      return {
        id: `hh-${num}`,
        name: `משפחה #${num}`,
        parentNames: `הורי משפחה #${num}`,
        childName: `ילד/ה #${num}`,
        phone: `050-555${String(1000 + num)}`,
        email: `family${num}@example.com`,
        monthlyTuitionBase: BASE_MONTHLY_TUITION,
        rolloverHoursFromPrevMonth: rollover,
      };
    }
  );
  
  export const MOCK_HOUSEHOLDS: Household[] = [
    ...FEATURED_HOUSEHOLDS,
    ...ADDITIONAL_HOUSEHOLDS,
  ];
  
  export const MOCK_VOLUNTEER_LOGS: VolunteerLog[] = [
    {
      id: 'vol-1',
      householdId: 'hh-1',
      volunteerName: 'דנה כהן',
      monthKey: '2026-12',
      date: '2026-12-01',
      hours: 6,
      category: 'shift',
      description: 'משמרת בוקר ותמיכה בפעילות יצירה',
      isPassiveEligible: true,
      passiveExpiresAt: '2026-12-08T12:00:00.000Z',
      status: 'approved',
      reviewedBy: 'אחראית התנדבויות',
      reviewedAt: '2026-12-01T18:00:00.000Z',
    },
    {
      id: 'vol-2',
      householdId: 'hh-1',
      volunteerName: 'יוסי כהן',
      monthKey: '2026-12',
      date: '2026-11-20',
      hours: 2,
      category: 'maintenance',
      description: 'תיקון מדפים וחיזוק מתקני חצר',
      isPassiveEligible: true,
      passiveExpiresAt: '2026-11-27T12:00:00.000Z',
      status: 'pending',
    },
    {
      id: 'vol-3',
      householdId: 'hh-2',
      volunteerName: 'מיכל לוי',
      monthKey: '2026-12',
      date: '2026-12-02',
      hours: 8,
      category: 'kitchen',
      description: 'הכנת ארוחות בוקר ובישול צהריים במטבח',
      isPassiveEligible: true,
      passiveExpiresAt: '2026-12-09T12:00:00.000Z',
      status: 'approved',
      reviewedBy: 'אחראית התנדבויות',
      reviewedAt: '2026-12-02T09:30:00.000Z',
    },
    {
      id: 'vol-4',
      householdId: 'hh-3',
      volunteerName: 'עומר מזרחי',
      monthKey: '2026-12',
      date: '2026-12-01',
      hours: 5,
      category: 'event',
      description: 'הקמה והפעלת תחנות קבלת שבת',
      isPassiveEligible: true,
      passiveExpiresAt: '2026-12-08T12:00:00.000Z',
      status: 'pending',
    },
    {
      id: 'vol-5',
      householdId: 'hh-4',
      volunteerName: 'שירה אברהם',
      monthKey: '2026-12',
      date: '2026-11-29',
      hours: 4,
      category: 'admin',
      description: 'ריכוז הזמנות ספקים וסידור תיקי בריאות',
      isPassiveEligible: true,
      passiveExpiresAt: '2026-12-06T12:00:00.000Z',
      status: 'approved',
      reviewedBy: 'אחראית התנדבויות',
      reviewedAt: '2026-11-30T14:00:00.000Z',
    },
  ];
  
  export const MOCK_TUITION_RECORDS: TuitionRecord[] = MOCK_HOUSEHOLDS.map((hh, index) => {
    if (hh.id === 'hh-1') {
      const discount = 650;
      const net = BASE_MONTHLY_TUITION - discount;
      return {
        id: 'tui-1',
        householdId: hh.id,
        monthKey: '2026-12',
        baseAmount: BASE_MONTHLY_TUITION,
        volunteerDiscountAmount: discount,
        finalAmountDue: net,
        amountPaid: net,
        paymentStatus: 'paid',
        proofFileName: 'אסמכתא_כהן_דצמבר.pdf',
        proofUploadedAt: '2026-12-01',
        notes: 'תשלום הושלם לאחר הנחת 10 שעות התנדבות (4 גלגול + 6 מאושרות)',
      };
    }
  
    if (hh.id === 'hh-2') {
      const discount = 1300;
      const net = BASE_MONTHLY_TUITION - discount;
      return {
        id: 'tui-2',
        householdId: hh.id,
        monthKey: '2026-12',
        baseAmount: BASE_MONTHLY_TUITION,
        volunteerDiscountAmount: discount,
        finalAmountDue: net,
        amountPaid: net,
        paymentStatus: 'pending_verification',
        proofFileName: 'העברה_לוי_3550.jpg',
        proofUploadedAt: '2026-12-02',
        notes: 'ממתין לאימות גזבר מול דף בנק',
      };
    }
  
    if (hh.id === 'hh-3') {
      return {
        id: 'tui-3',
        householdId: hh.id,
        monthKey: '2026-12',
        baseAmount: BASE_MONTHLY_TUITION,
        volunteerDiscountAmount: 0,
        finalAmountDue: BASE_MONTHLY_TUITION,
        amountPaid: 0,
        paymentStatus: 'overdue',
        notes: 'טרם הועלתה אסמכתא לחודש דצמבר',
      };
    }
  
    if (hh.id === 'hh-4') {
      const discount = 650;
      const net = BASE_MONTHLY_TUITION - discount;
      return {
        id: 'tui-4',
        householdId: hh.id,
        monthKey: '2026-12',
        baseAmount: BASE_MONTHLY_TUITION,
        volunteerDiscountAmount: discount,
        finalAmountDue: net,
        amountPaid: 2000,
        paymentStatus: 'partial',
        proofFileName: 'תשלום_חלקי_אברהם.pdf',
        proofUploadedAt: '2026-12-01',
        notes: `יתרה לתשלום: ${(net - 2000).toLocaleString('he-IL')} ₪`,
      };
    }
  
    const discount = hh.rolloverHoursFromPrevMonth >= 10 ? 650 : 0;
    const net = BASE_MONTHLY_TUITION - discount;
    const isPaid = index % 2 === 0;
  
    return {
      id: `tui-${index + 1}`,
      householdId: hh.id,
      monthKey: '2026-12',
      baseAmount: BASE_MONTHLY_TUITION,
      volunteerDiscountAmount: discount,
      finalAmountDue: net,
      amountPaid: isPaid ? net : 0,
      paymentStatus: isPaid ? 'paid' : 'pending_verification',
      proofFileName: isPaid ? `אסמכתא_${index + 1}.pdf` : undefined,
      proofUploadedAt: isPaid ? '2026-12-01' : undefined,
    };
  });
  
  export const MOCK_PETTY_CASH: PettyCashReceipt[] = [
    {
      id: 'pc-1',
      submittedBy: 'מיכל לוי',
      householdId: 'hh-2',
      date: '2026-12-01',
      amount: 184,
      merchant: 'ירקות השוק והטבע',
      category: 'kitchen',
      description: 'ירקות טריים, קולורבי ודלעת לארוחות השבוע',
      receiptUrlOrName: 'קבלה_שוק_0112.jpg',
      status: 'approved',
    },
    {
      id: 'pc-2',
      submittedBy: 'רונית (צוות חינוכי)',
      date: '2026-12-02',
      amount: 96,
      merchant: 'כפר השעשועים ויצירה',
      category: 'supplies',
      description: 'צבעי גואש, בריסטולים ודבק לציורי חורף',
      receiptUrlOrName: 'קבלה_יצירה_0212.pdf',
      status: 'pending',
    },
  ];
  
  export const MOCK_SHIFTS: ShiftSlot[] = [
    {
      id: 'sh-1',
      date: '2026-12-03',
      shiftType: 'morning',
      title: 'משמרת בוקר (08:00–12:00)',
      requiredParents: 1,
      assignedParentNames: ['דנה כהן'],
      assignedHouseholdIds: ['hh-1'],
      staffLeadName: 'יעל (גננת מובילה)',
    },
    {
      id: 'sh-2',
      date: '2026-12-03',
      shiftType: 'afternoon',
      title: 'משמרת צהריים (12:30–16:30)',
      requiredParents: 1,
      assignedParentNames: [],
      assignedHouseholdIds: [],
      staffLeadName: 'רונית (סייעת מובילה)',
      notes: 'חסר הורה לכיסוי משמרת צהריים',
    },
    {
      id: 'sh-3',
      date: '2026-12-04',
      shiftType: 'special',
      title: 'קבלת שבת ופעילות חצר (09:00–12:30)',
      requiredParents: 2,
      assignedParentNames: ['עומר מזרחי'],
      assignedHouseholdIds: ['hh-3'],
      staffLeadName: 'יעל (גננת מובילה)',
      notes: 'דרוש הורה נוסף לסיוע בהגשה ובחצר',
    },
  ];
  
  export const MOCK_KITCHEN_ITEMS: KitchenItem[] = [
    {
      id: 'kit-1',
      name: 'עדשים כתומות וקטניות',
      category: 'dry',
      unit: 'ק"ג',
      quantityOnHand: 6,
      minThreshold: 3,
      status: 'in_stock',
      lastUpdated: '2026-12-01',
    },
    {
      id: 'kit-2',
      name: 'טחינה גולמית ויוגורט טבעי',
      category: 'dairy',
      unit: 'יחידות',
      quantityOnHand: 3,
      minThreshold: 5,
      status: 'low',
      lastUpdated: '2026-12-02',
    },
    {
      id: 'kit-3',
      name: 'ירקות שורש ודלעת למרק',
      category: 'produce',
      unit: 'ארגזים',
      quantityOnHand: 0,
      minThreshold: 2,
      status: 'out_of_stock',
      lastUpdated: '2026-12-02',
    },
    {
      id: 'kit-4',
      name: 'מגבונים ונוזל חיטוי משטחים',
      category: 'cleaning',
      unit: 'חבילות',
      quantityOnHand: 4,
      minThreshold: 4,
      status: 'low',
      lastUpdated: '2026-11-30',
    },
  ];
  
  export const MOCK_RECIPES: RecipeItem[] = [
    {
      id: 'rec-1',
      title: 'מרק עדשים כתומות ודלעת',
      mealType: 'lunch',
      servings: 31,
      ingredients: [
        { name: 'עדשים כתומות', quantity: '1.5 ק"ג', kitchenItemId: 'kit-1' },
        { name: 'דלעת וגזר', quantity: '2.0 ק"ג', kitchenItemId: 'kit-3' },
        { name: 'שמן זית ותבלינים עדינים', quantity: 'לפי טעם' },
      ],
      allergens: ['ללא גלוטן', 'ללא אגוזים'],
      notes: 'מוגש עם לחם מלא בצד',
    },
    {
      id: 'rec-2',
      title: 'ארוחת בוקר ירקות, טחינה וכריכים',
      mealType: 'breakfast',
      servings: 31,
      ingredients: [
        { name: 'טחינה גולמית', quantity: '500 גרם', kitchenItemId: 'kit-2' },
        { name: 'מלפפון, עגבנייה וקולורבי', quantity: '3.0 ק"ג' },
      ],
      allergens: ['שומשום', 'חיטה'],
    },
  ];
  
  export const MOCK_BUDGET_LINES: BudgetLine[] = [
    {
      id: 'bud-1',
      code: '100',
      title: 'שכר צוות חינוכי ומטפלים',
      category: 'salaries',
      annualBudget: 1320000,
      plannedToDate: 440000,
      actualSpentToDate: 436500,
      bankVerifiedBalance: 436500,
    },
    {
      id: 'bud-2',
      code: '200',
      title: 'שכירות מבנה, ארנונה ותשתיות',
      category: 'rent_utilities',
      annualBudget: 264000,
      plannedToDate: 88000,
      actualSpentToDate: 88000,
      bankVerifiedBalance: 88000,
    },
    {
      id: 'bud-3',
      code: '300',
      title: 'הזנה, מטבח וחומרי ניקיון',
      category: 'food_kitchen',
      annualBudget: 168000,
      plannedToDate: 56000,
      actualSpentToDate: 58200,
      bankVerifiedBalance: 57500,
    },
    {
      id: 'bud-4',
      code: '400',
      title: 'פעילויות העשרה, חוגים וציוד',
      category: 'activities',
      annualBudget: 96000,
      plannedToDate: 32000,
      actualSpentToDate: 29400,
      bankVerifiedBalance: 29400,
    },
  ];