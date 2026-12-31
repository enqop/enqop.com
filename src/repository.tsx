import { ArrowUpRight } from "lucide-react";
import type * as React from "react";
import { ButtonLink } from "@/components/ui/button";
import { GITHUB } from "@/content/links";

export interface RepositoryProps extends Pick<React.ComponentProps<typeof ButtonLink>, "size"> {
  name: string;
  children?: string;
}

/** The way to the code of a project. */
export function Repository({ name, children = "GitHub", size }: RepositoryProps) {
  return (
    <ButtonLink href={`${GITHUB}/${name}`} variant="outline" size={size} aria-label={`${name} on GitHub`}>
      {children} <ArrowUpRight />
    </ButtonLink>
  );
}
