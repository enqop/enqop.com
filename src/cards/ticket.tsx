import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RollingNumber } from "@/components/ui/rolling-number";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup } from "@/components/ui/toggle-group";

const seats = [
  { value: "floor", label: "Floor", price: 48 },
  { value: "balcony", label: "Balcony", price: 72 },
] as const;
const DRINK = 9;

/** A small piece of a product, to see what a theme does to it. Everything on it works. */
export function Ticket() {
  const [seat, setSeat] = React.useState<string>("floor");
  const [drink, setDrink] = React.useState(true);
  const [bought, setBought] = React.useState(false);
  const price = seats.find(({ value }) => value === seat)?.price ?? seats[0].price;
  return (
    <div className="flex h-full flex-col gap-5 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="type-heading">Night Train</p>
          <p className="type-small mt-0.5 text-muted-foreground">Friday, 20:30</p>
        </div>
        <span role="status">
          <Badge tone={bought ? "neutral" : "success"}>{bought ? "Purchased" : "On sale"}</Badge>
        </span>
      </div>
      <ToggleGroup
        label="Seat"
        value={seat}
        onValueChange={setSeat}
        items={seats.map(({ value, label }) => ({ value, label }))}
      />
      <Switch label="Drink at the bar" checked={drink} onCheckedChange={setDrink} />
      <div className="mt-auto flex items-end justify-between gap-3 border-separator border-t pt-5">
        <p className="type-figure">
          $<RollingNumber value={price + (drink ? DRINK : 0)} />
        </p>
        <Button variant="secondary" onClick={() => setBought((before) => !before)}>
          {bought ? "Cancel ticket" : "Buy ticket"}
        </Button>
      </div>
    </div>
  );
}
