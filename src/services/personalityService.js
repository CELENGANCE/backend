const analyzePersonality = (
  income,
  dailyExpense,
  savingsGoalCount = 0
) => {
  const monthlyExpense = dailyExpense * 30;
  const expenseRatio = monthlyExpense / income;

  let personality = "";
  let score = 0;
  let insight = "";

  if (expenseRatio < 0.4) {
    personality = "Saver";
    score = 90;
    insight =
      "Kamu memiliki kebiasaan mengelola uang dengan baik dan mampu menekan pengeluaran.";
  } else if (expenseRatio < 0.6) {
    personality = "Balanced Planner";
    score = 80;
    insight =
      "Kamu memiliki keseimbangan yang cukup baik antara pengeluaran dan pemasukan.";
  } else if (expenseRatio < 0.8) {
    personality = "Goal Chaser";
    score = 70;
    insight =
      "Kamu cukup aktif mengelola keuangan, terutama dalam mencapai target finansial.";
  } else {
    personality = "Impulsive Spender";
    score = 55;
    insight =
      "Pengeluaranmu cukup tinggi dibanding pemasukan. Pertimbangkan membuat batas anggaran.";
  }

  if (savingsGoalCount >= 2) {
    personality = "Goal Chaser";
    score += 5;
  }

  return {
    personality,
    score,
    insight
  };
};

module.exports = {
  analyzePersonality
};
