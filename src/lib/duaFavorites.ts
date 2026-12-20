export function readFavorites(): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem('dua.list') ?? '[]');
    return Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : [];
  } catch { return []; }
}

export function toggleDuaFavorite(favorites: string[], id: string) {
  return favorites.includes(id) ? favorites.filter(item => item !== id) : [...favorites, id];
}
