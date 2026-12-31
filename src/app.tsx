import * as React from "react";
import { profiles } from "./content/links";
import { Valley } from "./sections/world";

/** If the page breaks, there is still a name, and a way to reach whoever it belongs to. */
class Net extends React.Component<{ children: React.ReactNode }, { broken: boolean }> {
  override state = { broken: false };

  static getDerivedStateFromError = () => ({ broken: true });

  override render() {
    if (!this.state.broken) return this.props.children;
    return (
      <main className="document">
        <div className="flex flex-col items-start gap-4">
          <h1 className="type-title">Enrique Jose Ortega</h1>
          <p className="type-lead">Something went wrong. Reload the page, or use one of these links.</p>
          <ul className="flex gap-5">
            <li>
              <a href="./">Reload</a>
            </li>
            <li>
              <a href="./work/cabin">Experience</a>
            </li>
            {profiles.map(({ name, href }) => (
              <li key={name}>
                <a href={href}>{name}</a>
              </li>
            ))}
          </ul>
        </div>
      </main>
    );
  }
}

export const App = () => (
  <Net>
    <Valley />
  </Net>
);
