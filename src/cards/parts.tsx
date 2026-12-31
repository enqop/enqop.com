import type * as React from "react";
import { cn } from "@/components/lib/cn";
import { Badge } from "@/components/ui/badge";
import { DescriptionList, type DescriptionListProps } from "@/components/ui/description-list";

/** A part of a page in the valley, with a name. */
export function Part({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <section className="border-separator border-t pt-5">
      <h3 className="type-subheading">{name}</h3>
      <div className="mt-2.5 flex flex-col gap-3">{children}</div>
    </section>
  );
}

export function Text({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("prose text-muted-foreground", className)} {...props} />;
}

export function Strong(props: React.ComponentProps<"strong">) {
  return <strong className="font-medium text-foreground" {...props} />;
}

/** Names on the left and what they mean on the right, on every page in the same two columns. */
export function Facts({ items }: Pick<DescriptionListProps, "items">) {
  return (
    <DescriptionList
      items={items}
      className="[&>div]:grid [&>div]:grid-cols-[7rem_minmax(0,1fr)] [&>div]:gap-x-4 sm:[&>div]:grid-cols-[9rem_minmax(0,1fr)] [&_dd]:text-ui [&_dd]:font-normal [&_dd]:text-muted-foreground [&_dt]:text-ui [&_dt]:font-medium [&_dt]:text-foreground"
    />
  );
}

/** For what is still being made. It is never next to something finished. */
export const InProgress = () => (
  <Badge tone="info" dot>
    In progress
  </Badge>
);

/** It works, and is still being worked on. */
export const InDevelopment = () => (
  <Badge tone="info" dot>
    In development
  </Badge>
);

/** Nobody can see the code, and that is on purpose. */
export const Private = ({ children = "Private project" }: { children?: React.ReactNode }) => <Badge>{children}</Badge>;

/** Anybody can read the code. */
export const Open = () => <Badge tone="success">Open source on GitHub</Badge>;

export const Row = ({ children }: { children: React.ReactNode }) => (
  <div className="flex flex-wrap gap-2">{children}</div>
);

export interface PictureProps {
  src: string;
  alt: string;
  width: number;
  height: number;
  /** The part that matters most, as an `object-position`. */
  focus?: string;
}

/** A picture of a product, taken from the running program. */
export function Picture({ focus, alt, ...props }: PictureProps) {
  return (
    <img
      {...props}
      alt={alt}
      loading="lazy"
      decoding="async"
      style={{ objectPosition: focus }}
      className="surface block aspect-16/10 h-auto w-full object-cover"
    />
  );
}
