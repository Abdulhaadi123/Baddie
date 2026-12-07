/** Delivery geography for the address forms. Suggestions only: the city field accepts any town. */
export const PROVINCES = ["Punjab", "Sindh", "Khyber Pakhtunkhwa", "Balochistan", "Islamabad Capital Territory", "Azad Jammu & Kashmir", "Gilgit-Baltistan"] as const;

export const CITY_SUGGESTIONS = [
  "Karachi", "Lahore", "Islamabad", "Rawalpindi", "Faisalabad", "Multan", "Peshawar", "Quetta", "Hyderabad", "Sialkot",
  "Gujranwala", "Bahawalpur", "Sargodha", "Abbottabad", "Sukkur", "Larkana", "Mirpur", "Gujrat",
] as const;

/** The province a well-known city belongs to, used to pre-fill the province after the city is typed. */
export const CITY_PROVINCE: Record<string, (typeof PROVINCES)[number]> = {
  Karachi: "Sindh", Hyderabad: "Sindh", Sukkur: "Sindh", Larkana: "Sindh",
  Lahore: "Punjab", Rawalpindi: "Punjab", Faisalabad: "Punjab", Multan: "Punjab", Sialkot: "Punjab", Gujranwala: "Punjab", Bahawalpur: "Punjab", Sargodha: "Punjab", Gujrat: "Punjab",
  Islamabad: "Islamabad Capital Territory",
  Peshawar: "Khyber Pakhtunkhwa", Abbottabad: "Khyber Pakhtunkhwa",
  Quetta: "Balochistan",
  Mirpur: "Azad Jammu & Kashmir",
};
