import { Search } from "lucide-react";
import { Button } from "@/components/Button";
import type { Dictionary } from "@/lib/i18n-shared";
import { genres, styles } from "@/lib/validations";

type HomeFiltersProps = {
  filters: {
    q?: string;
    tag?: string;
    genre?: string;
    style?: string;
  };
  dictionary: Dictionary["filters"];
};

export function HomeFilters({ filters, dictionary }: HomeFiltersProps) {
  return (
    <form action="/" className="grid gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[1fr_0.8fr_0.7fr_0.7fr_auto]">
      <label className="space-y-1 text-sm font-semibold text-slate-600">
        {dictionary.search}
        <input
          name="q"
          defaultValue={filters.q ?? ""}
          placeholder={dictionary.searchPlaceholder}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-950 outline-none focus:border-cyan-500"
        />
      </label>
      <label className="space-y-1 text-sm font-semibold text-slate-600">
        {dictionary.tag}
        <input
          name="tag"
          defaultValue={filters.tag ?? ""}
          placeholder={dictionary.tagPlaceholder}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-950 outline-none focus:border-cyan-500"
        />
      </label>
      <label className="space-y-1 text-sm font-semibold text-slate-600">
        {dictionary.genre}
        <select name="genre" defaultValue={filters.genre ?? ""} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-950 outline-none focus:border-cyan-500">
          <option value="">{dictionary.all}</option>
          {genres.map((genre) => <option key={genre} value={genre}>{genre}</option>)}
        </select>
      </label>
      <label className="space-y-1 text-sm font-semibold text-slate-600">
        {dictionary.style}
        <select name="style" defaultValue={filters.style ?? ""} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-950 outline-none focus:border-cyan-500">
          <option value="">{dictionary.all}</option>
          {styles.map((style) => <option key={style} value={style}>{style}</option>)}
        </select>
      </label>
      <div className="flex items-end">
        <Button type="submit" className="w-full">
          <Search size={16} />
          {dictionary.filter}
        </Button>
      </div>
    </form>
  );
}
