/**
 * Persistence helpers for the savings movement history.
 * Call these with the same MySQL connection/transaction used to update balances.
 */
async function recordMovement(connection, userId, fromGoalId, toGoalId, amount) {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) return;

    try {
        await connection.query(
            `INSERT INTO savings_movements
                (user_id, from_goal_id, to_goal_id, amount)
             VALUES (?, ?, ?, ?)`,
            [userId, fromGoalId, toGoalId, value]
        );
    } catch (error) {
        // Movement history is optional. Older Railway databases may not have
        // this table yet; do not roll back a valid goal balance change for it.
        if (error.code === 'ER_NO_SUCH_TABLE') {
            console.warn(
                'Savings movement history was skipped because savings_movements is missing. Apply 20261213_savings_movements.sql to enable it.'
            );
            return;
        }
        throw error;
    }
}

module.exports = { recordMovement };
