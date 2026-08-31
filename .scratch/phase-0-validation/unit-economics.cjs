const plans = Object.freeze([
  Object.freeze({ name: 'Starter', revenue: 249, images: 50, signals: 2000, places: 200, infra: 12, support: 20 }),
  Object.freeze({ name: 'Growth', revenue: 649, images: 200, signals: 10000, places: 1000, infra: 25, support: 60 }),
  Object.freeze({ name: 'Scale', revenue: 1499, images: 600, signals: 50000, places: 3000, infra: 60, support: 150 }),
]);

function money(value) {
  return Math.round(value * 100) / 100;
}

function calculateFullQuotaPlans({
  acceptedImageCost = 0.24,
  rawSignalCost = 0.001,
  placesCost = 0.025,
  paymentRate = 0.032,
} = {}) {
  return plans.map(plan => {
    const cogs = money(
      plan.images * acceptedImageCost
      + plan.signals * rawSignalCost
      + plan.places * placesCost
      + plan.infra
      + plan.support
      + plan.revenue * paymentRate,
    );
    return Object.freeze({
      ...plan,
      cogs,
      contribution: money(plan.revenue - cogs),
      marginPct: Math.round(((plan.revenue - cogs) / plan.revenue) * 1000) / 10,
    });
  });
}

module.exports = { calculateFullQuotaPlans };
