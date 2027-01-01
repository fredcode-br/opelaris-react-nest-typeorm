/** "Veículos › Manutenção": o mesmo nome pode existir em mais de uma categoria principal. */
export const categoryLabel = (category: { name: string; parentName: string | null }) =>
  category.parentName ? `${category.parentName} › ${category.name}` : category.name;
