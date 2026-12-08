/**
 * Build `/api/hotel/menu` query URL for All, Specials, Combos, Veg, or Non-Veg filter pills.
 */
export function buildMenuApiUrl(filterKey = 'any') {
  if (filterKey === 'specials') {
    return '/api/hotel/menu?specials=true';
  }
  if (filterKey === 'combos') {
    return '/api/hotel/menu?category=Combos';
  }
  return `/api/hotel/menu?diet=${encodeURIComponent(filterKey || 'any')}`;
}

/**
 * Render menu dish and combo cards into a grid container.
 */
export function renderMenuCards(containerEl, items = []) {
  if (!containerEl) return;
  containerEl.innerHTML = '';

  if (items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No dishes match this filter.';
    containerEl.appendChild(empty);
    return;
  }

  for (const item of items) {
    const card = document.createElement('div');
    card.className = 'doc-card';

    const head = document.createElement('div');
    head.className = 'doc-card-head';

    const name = document.createElement('div');
    name.className = 'doc-name';
    name.textContent = item.name;
    head.appendChild(name);

    if (item.priceInr) {
      const price = document.createElement('span');
      price.className = 'doc-price';
      price.textContent = `Rs. ${item.priceInr}`;
      head.appendChild(price);
    }

    const local = document.createElement('div');
    local.className = 'doc-local';
    local.textContent = `${item.nameTa} · ${item.category}`;

    const tags = document.createElement('div');
    tags.className = 'doc-tags';

    const dietTag = document.createElement('span');
    dietTag.className = `diet-badge ${item.diet}`;
    dietTag.textContent = item.diet === 'veg' ? 'Veg' : 'Non-Veg';

    const spiceTag = document.createElement('span');
    spiceTag.className = 'doc-tag';
    spiceTag.textContent = item.spiceLevel;

    tags.append(dietTag, spiceTag);
    if (item.isCombo) {
      const comboTag = document.createElement('span');
      comboTag.className = 'doc-tag combo-tag';
      comboTag.textContent = 'Combo';
      tags.appendChild(comboTag);
    }
    if (item.isChefSpecial) {
      const sp = document.createElement('span');
      sp.className = 'doc-tag chef-tag';
      sp.textContent = 'Chef Special';
      tags.appendChild(sp);
    }

    const desc = document.createElement('div');
    desc.className = 'apt-meta';
    desc.textContent = item.description;

    card.append(head, local, tags, desc);

    if (Array.isArray(item.pairings) && item.pairings.length > 0) {
      const pairLine = document.createElement('div');
      pairLine.className = 'doc-pairing';
      pairLine.textContent = `Pairs with: ${item.pairings.slice(0, 2).join(', ')}`;
      card.appendChild(pairLine);
    }

    const allergenLine = document.createElement('div');
    allergenLine.className = 'doc-pairing';
    allergenLine.textContent =
      Array.isArray(item.allergens) && item.allergens.length > 0
        ? `Allergens: ${item.allergens.join(', ')}`
        : 'Allergen-free (no dairy, nuts, gluten, fish, or egg)';
    card.appendChild(allergenLine);

    containerEl.appendChild(card);
  }
}
