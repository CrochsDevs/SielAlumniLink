import { COUNTRY_CODES, countryName, PHILIPPINES } from "../../../Shared/employment-address.js";
import { PHILIPPINES_ADDRESSES } from "../data/philippinesAddresses.js";

export const emptyAddress = { country: "", province: "", city: "" };
const addressKey = value => value.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function prefillEmploymentAddress(address, location) {
  if (address?.country) return { ...emptyAddress, ...address };
  const parts = typeof location === "string" ? location.split(",").map(addressKey).filter(Boolean) : [];
  if (!parts.length) return emptyAddress;
  const country = COUNTRY_CODES.find(code => addressKey(countryName(code)) === parts.at(-1));
  if (country && country !== PHILIPPINES) return { ...emptyAddress, country };

  const knownProvince = Object.keys(PHILIPPINES_ADDRESSES).find(province => parts.includes(addressKey(province)));
  const places = knownProvince ? [[knownProvince, PHILIPPINES_ADDRESSES[knownProvince]]] : Object.entries(PHILIPPINES_ADDRESSES);
  const matches = places.flatMap(([province, cities]) => cities
    .filter(city => parts.includes(addressKey(city)))
    .map(city => ({ country: PHILIPPINES, province, city })));
  if (matches.length === 1) return matches[0];
  return { ...emptyAddress, country: knownProvince ? PHILIPPINES : country || "", province: knownProvince || "" };
}
export const emptyMonth = { month: "", year: "" };
export const parseMonthSelection = value => {
  const [year = "", month = ""] = (value || "").split("-");
  return { month, year };
};
export const monthValue = ({ month, year }) => month && year ? `${year}-${month}` : "";
export const addressError = ({ country, province }) => {
  if (!country) return "Please select a country.";
  if (country === PHILIPPINES && !province) return "Please select a province or region.";
  return "";
};

export const OTHER_SECTOR = "Other / Not Specified";
export const EMPLOYMENT_SECTORS = [
  "Government / Public Sector",
  "Private Sector",
  "Local Government Unit (LGU)",
  "National Government Agency (NGA)",
  "State Universities and Colleges (SUCs)",
  "Private Educational Institutions",
  "Academe / Education",
  "Information Technology (IT) / ICT",
  "Business Process Outsourcing (BPO)",
  "Banking and Finance",
  "Healthcare and Medical Services",
  "Manufacturing and Industrial",
  "Construction and Engineering",
  "Agriculture, Forestry, and Fisheries",
  "Hospitality, Tourism, and Food Services",
  "Retail and Wholesale Trade",
  "Transportation and Logistics",
  "Telecommunications",
  "Media and Communications",
  "Research and Development",
  "Non-Government Organizations (NGOs)",
  "Non-Profit Organizations",
  "Freelancing / Independent Contractor",
  "Self-Employed / Entrepreneurship",
  "Professional and Technical Services",
  "Legal Services",
  "Security and Defense",
  "Energy and Utilities",
  "Real Estate and Property Management",
  "Arts, Design, and Creative Industries",
  "Religious Organizations",
  "International Organizations",
  "Social Services and Community Development",
  "Mining and Quarrying",
  "Environmental and Natural Resources",
  "Education and Training Services",
  "Science and Technology",
  "Automotive and Transportation Services",
  "E-commerce and Digital Services",
  "Other / Not Specified",
];

