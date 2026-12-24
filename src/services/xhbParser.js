export const xhbParser = {
  parse: (xmlString) => {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlString, 'text/xml');

    const parseError = xmlDoc.querySelector('parsererror');
    if (parseError) {
      throw new Error('Invalid HomeBank (.xhb) XML file');
    }

    // Extract Categories
    const catNodes = xmlDoc.getElementsByTagName('cat');
    const catByKey = new Map();
    const categories = [];
    for (let i = 0; i < catNodes.length; i++) {
      const key = catNodes[i].getAttribute('key');
      const name = (catNodes[i].getAttribute('name') || '').trim();
      const parent = catNodes[i].getAttribute('parent');
      if (!name) continue;
      const entry = { key, name, parent };
      categories.push(entry);
      if (key) catByKey.set(key, entry);
    }

    // Resolve full path recursively with cycle protection
    const getFullPath = (cat, visited = new Set()) => {
      if (cat.key) {
        if (visited.has(cat.key)) return cat.name;
        visited.add(cat.key);
      }
      if (cat.parent && catByKey.has(cat.parent)) {
        const parentCat = catByKey.get(cat.parent);
        return `${getFullPath(parentCat, visited)}:${cat.name}`;
      }
      return cat.name;
    };

    const catPathByKey = new Map();
    const resolvedCategorySet = new Set();
    for (const cat of categories) {
      const fullPath = getFullPath(cat);
      if (cat.key) catPathByKey.set(cat.key, fullPath);
      resolvedCategorySet.add(fullPath);
    }
    const resolvedCategories = Array.from(resolvedCategorySet).sort((a, b) => a.localeCompare(b));

    // Extract Payees & default category/paymode metadata
    const payNodes = xmlDoc.getElementsByTagName('pay');
    const payeeSet = new Set();
    const payeeDefaults = {};

    for (let i = 0; i < payNodes.length; i++) {
      const rawName = (payNodes[i].getAttribute('name') || '').trim();
      if (!rawName) continue;
      payeeSet.add(rawName);

      const catKey = payNodes[i].getAttribute('category');
      const rawPaymode = payNodes[i].getAttribute('paymode');
      const resolvedCat = catKey && catPathByKey.has(catKey) ? catPathByKey.get(catKey) : '';
      const parsedMode = rawPaymode !== null && rawPaymode !== '' ? Number.parseInt(rawPaymode, 10) : NaN;
      const mode = Number.isInteger(parsedMode) && parsedMode >= 0 && parsedMode <= 11 ? parsedMode : 0;

      if (resolvedCat || mode > 0) {
        payeeDefaults[rawName.toLowerCase()] = {
          category: resolvedCat,
          mode,
        };
      }
    }
    const payees = Array.from(payeeSet).sort((a, b) => a.localeCompare(b));

    // Extract Tags
    const tagNodes = xmlDoc.getElementsByTagName('tag');
    const tagSet = new Set();
    for (let i = 0; i < tagNodes.length; i++) {
      const tagName = (tagNodes[i].getAttribute('name') || '').trim();
      if (tagName) tagSet.add(tagName);
    }
    const tags = Array.from(tagSet).sort((a, b) => a.localeCompare(b));

    return {
      categories: resolvedCategories,
      payees,
      payeeDefaults,
      tags,
    };
  },
};
