import { Search } from "lucide-react";
import { Button } from "@/components/Button";
import { genres, styles } from "@/lib/validations";

type HomeFiltersProps = {
  filters: {
    q?: string;
    tag?: string;
    genre?: string;
    style?: string;
  };
};

export function HomeFilters({ filters }: HomeFiltersProps) {
  return (
    <form action="/" className="grid gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[1fr_0.8fr_0.7fr_0.7fr_auto]">
      <label className="space-y-1 text-sm font-semibold text-slate-600">
        Search
        <input
          name="q"
          defaultValue={filters.q ?? ""}
          placeholder="Title or description"
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-950 outline-none focus:border-cyan-500"
        />
      </label>
      <label className="space-y-1 text-sm font-semibold text-slate-600">
        Tag
        <input
          name="tag"
          defaultValue={filters.tag ?? ""}
          placeholder="generated, arcade..."
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-950 outline-none focus:border-cyan-500"
        />
      </label>
      <label className="space-y-1 text-sm font-semibold text-slate-600">
        Genre
        <select name="genre" defaultValue={filters.genre ?? ""} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-950 outline-none focus:border-cyan-500">
          <option value="">All</option>
          {genres.map((genre) => <option key={genre} value={genre}>{genre}</option>)}
        </select>
      </label>
      <label className="space-y-1 text-sm font-semibold text-slate-600">
        Style
        <select name="style" defaultValue={filters.style ?? ""} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-950 outline-none focus:border-cyan-500">
          <option value="">All</option>
          {styles.map((style) => <option key={style} value={style}>{style}</option>)}
        </select>
      </label>
      <div className="flex items-end">
        <Button type="submit" className="w-full">
          <Search size={16} />
          Filter
        </Button>
      </div>
    </form>
  );
}
