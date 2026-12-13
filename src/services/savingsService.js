/**
 * Persistence helpers for the savings movement history.
 * Call these with the same MySQL connection/transaction used to update balances.
 */
async function recordMovement(connection, userId, fromGoalId, toGoalId, amount) {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) return;

    await connection.query(
        `INSERT INTO savings_movements
            (user_id, from_goal_id, to_goal_id, amount)
         VALUES (?, ?, ?, ?)`,
        [userId, fromGoalId, toGoalId, value]
    );
}

module.exports = { recordMovement };
