export function money(value: number | string, currency = 'PKR') { return { amount: Number(value), currency }; }
