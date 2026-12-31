export function minor(value) {
  const [whole, fraction = ""] = String(value).split(".");
  return Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
}

export function decimal(amount) {
  if (!Number.isSafeInteger(amount)) return "";
  return (amount < 0 ? "-" : "") + Math.floor(Math.abs(amount) / 100) + "." +
    String(Math.abs(amount) % 100).padStart(2, "0");
}

export function shareFor(balance, people) {
  return Number.isSafeInteger(balance) && Number.isInteger(people) && people >= 2 &&
    people <= balance ? Math.ceil(balance / people) : 0;
}
