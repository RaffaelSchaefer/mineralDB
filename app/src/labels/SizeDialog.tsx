import { useState } from "react";
import { Button } from "@fluentui/react-components";
import { t } from "../i18n";
import { Modal } from "./UI";
import { parseMm, type Size } from "./order";
import { mm } from "./Controls";

export function CustomSize({
  size,
  name,
  apply,
  close,
}: {
  size: Size;
  name: string;
  apply: (next: Size) => void;
  close: () => void;
}) {
  const [w, setW] = useState(mm(size.width));
  const [h, setH] = useState(mm(size.height));
  const width = parseMm(w),
    height = parseMm(h);
  const title = t("Eigene Maße", "Custom dimensions");
  return (
    <Modal label={title} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (width && height) apply({ width, height });
        }}
      >
        <h2>{title}</h2>
        <p>{name}</p>
        <div className="labelPair">
          {[t("Breite", "Width"), t("Höhe", "Height")].map((label, i) => (
            <label key={i} className="labelNumber">
              {label}
              <span>
                <input
                  inputMode="decimal"
                  aria-label={label + " in mm"}
                  value={i ? h : w}
                  aria-invalid={!(i ? height : width)}
                  onChange={(e) => (i ? setH : setW)(e.target.value)}
                  onFocus={(e) => e.target.select()}
                />
                mm
              </span>
            </label>
          ))}
        </div>
        {(!width || !height) && (
          <small role="alert">
            {t(
              "Breite und Höhe müssen über 0 und höchstens 5.080 mm sein.",
              "Width and height must be greater than 0 and at most 5,080 mm.",
            )}
          </small>
        )}
        <div className="tools">
          <Button type="button" onClick={close}>
            {t("Abbrechen", "Cancel")}
          </Button>
          <Button
            type="submit"
            appearance="primary"
            disabled={!width || !height}
          >
            {t("Maße übernehmen", "Apply dimensions")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
