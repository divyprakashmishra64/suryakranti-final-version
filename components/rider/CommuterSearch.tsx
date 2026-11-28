"use client";

import Link from "next/link";
import { ArrowUpRight, Bookmark, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRiderSession } from "@/components/AppShell";
import { useI18n } from "@/lib/i18n";
import { popularSearches, searchLucknow, searchName, shortcutItems, type TravelShortcuts } from "@/lib/services/commuter-search";
import { changeTravelShortcuts, emptyShortcuts, loadTravelShortcuts, toggleSaved } from "@/lib/services/travel-shortcuts";

const categories = ["stations", "places", "energy", "services"] as const;
const prepend = (id: string, list: string[], limit: number) => [id, ...list.filter((item) => item !== id)].slice(0, limit);

export function CommuterSearch() {
  const { id } = useRiderSession();
  const { t, language } = useI18n();
  const [query, setQuery] = useState("");
  const [stored, setStored] = useState(emptyShortcuts);
  const panel = useRef<HTMLElement>(null);
  const matches = useMemo(() => searchLucknow(query), [query]);
  useEffect(() => {
    let active = true;
    void loadTravelShortcuts(id).then((value) => { if (active) setStored(value); });
    return () => { active = false; };
  }, [id]);

  async function update(change: (previous: TravelShortcuts) => TravelShortcuts) {
    setStored(await changeTravelShortcuts(id, change));
  }

  const remember = (item: string) => void update((previous) => ({ ...previous, recent: prepend(item, previous.recent, 6) }));
  const focusResult = () => panel.current?.querySelector<HTMLAnchorElement>(".commuter-search-results a")?.focus();
  const populated = Boolean(query.trim());
  return <section className="panel stack commuter-search" ref={panel} aria-labelledby="commuter-search-title">
    <header><h2 id="commuter-search-title">{t("search.title")}</h2><p>{t("search.intro")}</p></header>
    <form role="search" onSubmit={(event) => { event.preventDefault(); focusResult(); }}>
      <label htmlFor="commuter-search-input" className="sr-only">{t("search.label")}</label>
      <div className="commuter-search-field"><Search size={20} aria-hidden="true" />
        <input id="commuter-search-input" type="search" maxLength={80} value={query} autoComplete="off"
          placeholder={t("search.placeholder")} onChange={(event) => setQuery(event.currentTarget.value)}
          onKeyDown={(event) => { if (event.key === "ArrowDown" && matches.length) { event.preventDefault(); focusResult(); } }} />
      </div>
    </form>
    <p role="status" className={populated ? "muted" : "sr-only"}>{populated && t(matches.length ? "search.matches" : "search.empty", { count: matches.length })}</p>
    {populated ? <div className="commuter-search-results">
      {categories.map((category) => {
        const group = matches.filter((item) => item.category === category);
        if (!group.length) return null;
        return <section key={category}><h3>{t(`search.${category}`)}</h3><ul>
          {group.map((item) => {
            const saved = stored.saved.includes(item.id);
            const name = item.label ? t(item.label) : searchName(item, language);
            return <li key={item.id}>
              <Link href={item.href} onClick={() => remember(item.id)}>{name}<ArrowUpRight size={16} aria-hidden="true" /></Link>
              <button type="button" className="button button-quiet search-bookmark" aria-pressed={saved}
                aria-label={t(saved ? "search.unsave" : "search.save", { name })}
                onClick={() => void update((previous) => ({ ...previous, saved: toggleSaved(item.id, previous.saved) }))}>
                <Bookmark size={18} aria-hidden="true" fill={saved ? "currentColor" : "none"} />
              </button>
            </li>;
          })}
        </ul></section>;
      })}
    </div> : <div className="stack-tight">
      <ul className="commuter-search-suggestions" aria-label={t("search.suggested")}>
        {popularSearches.map((item) => <li key={item.id}><button type="button" className="button button-secondary"
          onClick={() => { setQuery(searchName(item, language)); panel.current?.querySelector("input")?.focus(); }}>
          {searchName(item, language)}</button></li>)}
      </ul>
      {(stored.recent.length > 0 || stored.saved.length > 0) && <details>
        <summary>{t("search.shortcuts")}</summary>
        {(["saved", "recent"] as const).map((kind) => stored[kind].length > 0 && <div key={kind} className="stack-tight">
          <h3>{t(`search.${kind}`)}</h3>
          <ul className="commuter-search-suggestions">{shortcutItems(stored[kind]).map((item) => <li key={item.id}>
            <Link className="button button-quiet" href={item.href} onClick={() => remember(item.id)}>{item.label ? t(item.label) : searchName(item, language)}</Link>
          </li>)}</ul>
          {kind === "recent" && <button type="button" className="button button-quiet" onClick={() => void update((previous) => ({ ...previous, recent: [] }))}>{t("search.clear")}</button>}
        </div>)}
      </details>}
    </div>}
  </section>;
}
