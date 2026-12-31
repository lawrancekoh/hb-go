export const groupTransactionsByDate = (transactions) => {
  if (!Array.isArray(transactions) || transactions.length === 0) {
    return [];
  }

  const groups = [];

  for (const t of transactions) {
    const dateKey = t.date || 'Unknown Date';
    const amountNum = Number.parseFloat(t.amount || 0) || 0;

    let group = groups[groups.length - 1];
    if (!group || group.dateKey !== dateKey) {
      group = {
        dateKey,
        rawDate: t.date,
        subtotal: 0,
        blocks: [],
      };
      groups.push(group);
    }

    group.subtotal += amountNum;

    if (t.exported) {
      const lastBlock = group.blocks[group.blocks.length - 1];
      if (lastBlock && lastBlock.type === 'exported-group') {
        lastBlock.transactions.push(t);
      } else {
        group.blocks.push({
          type: 'exported-group',
          id: `exported-${t.id}`,
          transactions: [t],
        });
      }
    } else {
      group.blocks.push({
        type: 'pending',
        id: t.id,
        transaction: t,
      });
    }
  }

  return groups;
};
