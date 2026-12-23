export const expenseCategoryIds = [
  'fuel', 'maintenance', 'repair', 'parts', 'tuning', 'improvement', 'tires', 'detailing',
  'insurance', 'tax', 'parking', 'car_wash', 'toll_road', 'fine', 'other',
] as const;

export type ExpenseCategoryId = typeof expenseCategoryIds[number];

export const expenseSources = ['manual', 'event', 'fuel'] as const;
export type ExpenseSource = typeof expenseSources[number];

export type ExpenseDto = {
  id: string;
  categoryId: ExpenseCategoryId;
  title: string;
  description: string | null;
  amount: number;
  expenseDate: string;
  source: ExpenseSource;
  sourceUrl: string | null;
  version: number;
  authorName?: string;
  canEdit?: boolean;
};
