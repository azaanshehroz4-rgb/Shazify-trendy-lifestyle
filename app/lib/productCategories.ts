
export const PRODUCT_CATEGORIES = {
  Clothes: [
    "Women Clothes",
    "Men Clothes",
    "Kids Clothes",
    "Unstitched Clothes",
  ],

  Shoes: [
    "Women Shoes",
    "Men Shoes",
    "Kids Shoes",
  ],

  Fashion: [],
  Beauty: [],
  Electronics: [],
  Home: [],
} as const;

export type ParentCategory = keyof typeof PRODUCT_CATEGORIES;

export type Subcategory =
  (typeof PRODUCT_CATEGORIES)[ParentCategory][number];

export function getSubcategories(
  parentCategory: string
): readonly string[] {
  if (
    !Object.prototype.hasOwnProperty.call(
      PRODUCT_CATEGORIES,
      parentCategory
    )
  ) {
    return [];
  }

  return PRODUCT_CATEGORIES[
    parentCategory as ParentCategory
  ];
}

export function isValidParentCategory(
  value: string
): value is ParentCategory {
  return Object.prototype.hasOwnProperty.call(
    PRODUCT_CATEGORIES,
    value
  );
}

export function isValidSubcategory(
  parentCategory: string,
  subcategory: string
): boolean {
  return getSubcategories(parentCategory).includes(
    subcategory as never
  );
}
