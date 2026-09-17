const isPositiveNumber = (value) => Number.isFinite(Number(value)) && Number(value) > 0;
const isValidMonth = (value) => Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= 12;
const isValidYear = (value) => Number.isInteger(Number(value)) && Number(value) >= 2000 && Number(value) <= 9999;

module.exports = { isPositiveNumber, isValidMonth, isValidYear };