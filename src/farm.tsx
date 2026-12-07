import { useState, type FormEvent } from "react";
import { Info, Sprout } from "lucide-react";
import {
  adminApi,
  formatArea,
  formatDate,
  formatNumber,
  MAX_FARM_AREA_SQM,
  type AdminUser,
  type LandCapacity,
} from "./api";
import { Fact, FarmAreaField } from "./ui";

/**
 * A farmer's verified farm size and what it allows them to sell
 * (backend utils/landCap.js: dozens = planting area × plants per m² × stems per plant ÷ 12).
 */
export function FarmAreaPanel({
  user,
  capacity,
  notify,
  onSaved,
}: {
  user: AdminUser;
  capacity: LandCapacity | null;
  notify: (message: string, tone?: "success" | "error") => void;
  onSaved: (user: AdminUser, capacity: LandCapacity) => void;
}) {
  const [value, setValue] = useState(user.farmArea ? String(user.farmArea) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showAll, setShowAll] = useState(false);

  const sqm = Number(value);
  const valid = sqm > 0 && sqm <= MAX_FARM_AREA_SQM;
  const unchanged = valid && sqm === user.farmArea;

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!valid || unchanged) return;
    setBusy(true);
    setError("");
    try {
      const result = await adminApi.setFarmArea(user._id, sqm);
      onSaved(result.user, result.landCapacity);
      notify(`Farm size set to ${formatArea(sqm)}. The farmer has been notified.`);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not save the farm size.";
      setError(message);
      notify(message, "error");
    } finally {
      setBusy(false);
    }
  };

  const varieties = capacity?.varieties ?? [];
  const inUse = varieties.filter((v) => v.listedDozens > 0 || v.soldDozens > 0);
  const rows = showAll || !inUse.length ? varieties : inUse;
  const placeholderData = varieties.some((v) => v.placeholder);

  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">LAND CAPACITY</span>
          <h3>Farm size and selling limit</h3>
        </div>
        <Sprout size={20} className="panel-heading-icon" aria-hidden="true" />
      </div>

      {!user.farmArea ? (
        <div className="info-banner info-banner-warning">
          <Info size={18} />
          <span>
            No confirmed farm size yet, so this farmer <strong>can&apos;t list or sell</strong>.
            {user.farmAreaDeclared
              ? ` They declared ${formatArea(user.farmAreaDeclared)} at sign-up.`
              : " They didn't declare one."}{" "}
            Check the Farmer ID and enter the size below.
          </span>
        </div>
      ) : null}

      <div className="activity-grid">
        <Fact
          label="Confirmed farm size"
          value={user.farmArea ? formatArea(user.farmArea) : "Not confirmed"}
        />
        <Fact
          label="Declared at sign-up"
          value={user.farmAreaDeclared ? formatArea(user.farmAreaDeclared) : "—"}
        />
        {capacity?.netPlantingAreaSqm ? (
          <>
            <Fact
              label="Land in use"
              value={`${formatNumber(capacity.usedSqm)} of ${formatNumber(capacity.netPlantingAreaSqm)} m²`}
            />
            <Fact label="Land still free" value={`${formatNumber(capacity.remainingSqm)} m²`} />
          </>
        ) : null}
        {user.farmAreaVerifiedAt ? (
          <Fact label="Confirmed on" value={formatDate(user.farmAreaVerifiedAt)} />
        ) : null}
      </div>

      {capacity?.netPlantingAreaSqm && rows.length ? (
        <div className="capacity-table">
          <div className="capacity-table-head">
            <h4>{inUse.length && !showAll ? "Varieties in use" : "What this farm can grow"}</h4>
            {inUse.length ? (
              <button className="text-button" onClick={() => setShowAll((v) => !v)}>
                {showAll ? "Show varieties in use" : "Show all varieties"}
              </button>
            ) : null}
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Variety</th>
                  <th>Listed</th>
                  <th>Sold this cycle</th>
                  <th>Can still list</th>
                  <th>Whole farm, per cycle</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((v) => (
                  <tr key={v.variety}>
                    <td>
                      <strong className="table-primary">{v.variety}</strong>
                      <small className="table-sub">{v.cycleDays}-day harvest cycle</small>
                    </td>
                    <td>{formatNumber(v.listedDozens)} dz</td>
                    <td>{formatNumber(v.soldDozens)} dz</td>
                    <td>
                      <strong>{formatNumber(v.remainingDozens)} dz</strong>
                    </td>
                    <td className="table-muted">{formatNumber(v.maxDozensPerCycle)} dz</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted small-print">
            Varieties share the same land: listing more of one leaves less room for the others.
            {placeholderData
              ? " The yield figures behind these limits are still placeholder values in the backend, not official DA data."
              : ""}
          </p>
        </div>
      ) : null}

      <form className="farm-area-form" onSubmit={(event) => void save(event)}>
        <FarmAreaField
          value={value}
          onChange={setValue}
          label={user.farmArea ? "Correct the farm size" : "Set the farm size"}
        />
        {error ? (
          <div className="form-error" role="alert">
            {error}
          </div>
        ) : null}
        <p className="muted small-print">
          Existing listings stay up. If the new size is smaller, the farmer can&apos;t add more
          until they are back under the limit.
        </p>
        <button className="button button-primary" disabled={busy || !valid || unchanged}>
          {busy ? "Saving…" : user.farmArea ? "Update farm size" : "Confirm farm size"}
        </button>
      </form>
    </section>
  );
}
