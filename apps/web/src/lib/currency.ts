/** The currency symbol chosen in Settings. Set once the branding has loaded. */
let symbol = '$';
export const setCurrencySymbol = (s: string) => {
  symbol = s || '$';
};
export const currencySymbol = () => symbol;
