import { COUNTRY_CODES, countryName, PHILIPPINES } from "../../../../Shared/employment-address.js";
import { emptyAddress } from "../../utils/employmentFields";
import EmploymentSectorSelect from "../career/EmploymentSectorSelect";
import { PHILIPPINES_ADDRESSES } from "../../data/philippinesAddresses";

const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const countryCodesByName = new Map(COUNTRY_CODES.map(code => [countryName(code), code]));
const alphabetical = (a, b) => a.localeCompare(b, "en", { sensitivity: "base" });
const philippinesName = countryName(PHILIPPINES);
const countries = [philippinesName, ...[...countryCodesByName.keys()].filter(name => name !== philippinesName).sort(alphabetical)];
const provinces = Object.keys(PHILIPPINES_ADDRESSES).sort(alphabetical);
const withSavedOption = (items, value) => value && !items.includes(value) ? [...items, value].sort(alphabetical) : items;

export function StudyMonthFields({ label, value, onChange, inputClass, labelClassName = "text-xs font-medium", required = false, allowFuture = false }) {
  const currentYear = Number(new Intl.DateTimeFormat("en-PH", { year: "numeric", timeZone: "Asia/Manila" }).format());
  const latestYear = currentYear + (allowFuture ? 50 : 0);
  const years = Array.from({ length: latestYear - 1899 }, (_, index) => String(latestYear - index));
  if (value.year && !years.includes(value.year)) years.unshift(value.year);

  return (
    <fieldset className="min-w-0">
      <legend className={labelClassName}>{label}{required ? " *" : " (optional)"}</legend>
      <div className="grid grid-cols-2 gap-2">
        <select aria-label={`${label} month`} className={inputClass} required={required || Boolean(value.year)} value={value.month}
          onChange={event => onChange({ ...value, month: event.target.value })}>
          <option value="">Month</option>
          {monthNames.map((name, index) => <option key={name} value={String(index + 1).padStart(2, "0")}>{name}</option>)}
        </select>
        <select aria-label={`${label} year`} className={inputClass} required={required || Boolean(value.month)} value={value.year}
          onChange={event => onChange({ ...value, year: event.target.value })}>
          <option value="">Year</option>
          {years.map(year => <option key={year}>{year}</option>)}
        </select>
      </div>
    </fieldset>
  );
}

export function AddressFields({ label, address, onChange, inputClass, labelClassName, previousLocation, required = true, error }) {
  const cities = Object.hasOwn(PHILIPPINES_ADDRESSES, address.province) ? [...PHILIPPINES_ADDRESSES[address.province]].sort(alphabetical) : [];
  return (
    <fieldset className="min-w-0 sm:col-span-2">
      <legend className="text-sm font-semibold">{label}</legend>
      {previousLocation && !address.country && (
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Previously saved as {previousLocation}.</p>
      )}
      <div className="mt-2 grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <EmploymentSectorSelect label="Country" labelClassName={labelClassName} searchLabel="Search countries" placeholder="Select a country" required={required}
            options={countries} value={address.country ? countryName(address.country) : ""} className={inputClass}
            onChange={name => {
              const country = countryCodesByName.get(name);
              if (country !== address.country) onChange({ ...emptyAddress, country });
            }} />
        </div>
        {address.country === PHILIPPINES && (
          <>
            <EmploymentSectorSelect label="Province / Region" labelClassName={labelClassName} searchLabel="Search provinces or regions" placeholder="Select a province or region"
              options={withSavedOption(provinces, address.province)} value={address.province} className={inputClass}
              onChange={province => {
                if (province !== address.province) onChange({ ...address, province, city: "" });
              }} />
            <EmploymentSectorSelect label="City / Municipality (optional)" labelClassName={labelClassName} searchLabel="Search cities or municipalities" placeholder="No city or municipality"
              required={false} disabled={!address.province} options={["", ...withSavedOption(cities, address.city)]} value={address.city} className={inputClass}
              onChange={city => onChange({ ...address, city })} />
          </>
        )}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-400">{error}</p>}
    </fieldset>
  );
}

