export type CatalogueCategory = "trending" | "popular" | "top_rated";

export type CatalogueMovie = {
  id: number;
  title: string;
  year: number | null;
  rating: number;
  overview: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  imdbId: string | null;
};

export type CatalogueMovieDetail = CatalogueMovie & {
  runtime: number | null;
  genres: string[];
  tagline: string;
};

export type CataloguePage = {
  page: number;
  totalPages: number;
  results: CatalogueMovie[];
  isMock: boolean;
};

export type TmdbOptions = {
  apiKey?: string;
  fetchFn?: typeof fetch;
};

const TMDB_API_BASE = "https://api.themoviedb.org/3";
const TMDB_IMG_BASE = "https://image.tmdb.org/t/p";
const STORAGE_TMDB_KEY = "nouflix.tmdbApiKey";
const FAKE_KEY = "FAKE_TMDB_API_KEY";

const MOCK_MOVIES: CatalogueMovieDetail[] = [
  {
    id: 120,
    title: "The Lord of the Rings: The Fellowship of the Ring",
    year: 2001,
    rating: 8.4,
    overview:
      "Young hobbit Frodo Baggins inherits a mysterious ring and sets out across Middle-earth to destroy it in Mount Doom.",
    posterUrl: `${TMDB_IMG_BASE}/w500/6oom5QYQ2yQTMJIbnvbkBL9cHo6.jpg`,
    backdropUrl: null,
    imdbId: "tt0120737",
    runtime: 178,
    genres: ["Adventure", "Fantasy", "Action"],
    tagline: "One ring to rule them all.",
  },
  {
    id: 693134,
    title: "Dune: Part Two",
    year: 2024,
    rating: 8.2,
    overview:
      "Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family.",
    posterUrl: `${TMDB_IMG_BASE}/w500/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg`,
    backdropUrl: null,
    imdbId: "tt15239678",
    runtime: 166,
    genres: ["Science Fiction", "Adventure"],
    tagline: "Long live the fighters.",
  },
  {
    id: 157336,
    title: "Interstellar",
    year: 2014,
    rating: 8.4,
    overview:
      "A team of explorers travel through a wormhole in space in an attempt to ensure humanity's survival.",
    posterUrl: `${TMDB_IMG_BASE}/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg`,
    backdropUrl: null,
    imdbId: "tt0816692",
    runtime: 169,
    genres: ["Adventure", "Drama", "Science Fiction"],
    tagline: "Mankind was born on Earth. It was never meant to die here.",
  },
  {
    id: 603,
    title: "The Matrix",
    year: 1999,
    rating: 8.2,
    overview:
      "A computer hacker learns from mysterious rebels about the true nature of his reality and his role in the war against its controllers.",
    posterUrl: `${TMDB_IMG_BASE}/w500/f89U3ADr1oiB1s9GkdPOEpXUk5H.jpg`,
    backdropUrl: null,
    imdbId: "tt0133093",
    runtime: 136,
    genres: ["Action", "Science Fiction"],
    tagline: "Free your mind.",
  },
  {
    id: 27205,
    title: "Inception",
    year: 2010,
    rating: 8.4,
    overview:
      "A skilled thief who steals corporate secrets through dream-sharing technology is given the task of planting an idea into a CEO's mind.",
    posterUrl: `${TMDB_IMG_BASE}/w500/oYuLEt3zVCKq57qu2F8dT7NIa6f.jpg`,
    backdropUrl: null,
    imdbId: "tt1375666",
    runtime: 148,
    genres: ["Action", "Science Fiction", "Adventure"],
    tagline: "Your mind is the scene of the crime.",
  },
  {
    id: 496243,
    title: "Parasite",
    year: 2019,
    rating: 8.5,
    overview:
      "Greed and class discrimination threaten the newly formed symbiotic relationship between the wealthy Park family and the destitute Kim clan.",
    posterUrl: `${TMDB_IMG_BASE}/w500/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg`,
    backdropUrl: null,
    imdbId: "tt6751668",
    runtime: 132,
    genres: ["Comedy", "Thriller", "Drama"],
    tagline: "Act like you own the place.",
  },
  {
    id: 155,
    title: "The Dark Knight",
    year: 2008,
    rating: 8.5,
    overview:
      "Batman raises the stakes in his war on crime as the Joker wreaks havoc and chaos on the people of Gotham.",
    posterUrl: `${TMDB_IMG_BASE}/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg`,
    backdropUrl: null,
    imdbId: "tt0468569",
    runtime: 152,
    genres: ["Drama", "Action", "Crime", "Thriller"],
    tagline: "Why so serious?",
  },
  {
    id: 872585,
    title: "Oppenheimer",
    year: 2023,
    rating: 8.1,
    overview:
      "The story of American scientist J. Robert Oppenheimer and his role in the development of the atomic bomb.",
    posterUrl: `${TMDB_IMG_BASE}/w500/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg`,
    backdropUrl: null,
    imdbId: "tt15398776",
    runtime: 181,
    genres: ["Drama", "History"],
    tagline: "The world forever changes.",
  },
  {
    id: 129,
    title: "Spirited Away",
    year: 2001,
    rating: 8.5,
    overview:
      "A young girl wanders into a world ruled by gods, witches, and spirits, and where humans are changed into beasts.",
    posterUrl: `${TMDB_IMG_BASE}/w500/39wmItIWsg5sZMyRUHLkWBcuVCM.jpg`,
    backdropUrl: null,
    imdbId: "tt0245429",
    runtime: 125,
    genres: ["Animation", "Family", "Fantasy"],
    tagline: "The tunnel led Chihiro to a mysterious town...",
  },
  {
    id: 329865,
    title: "Arrival",
    year: 2016,
    rating: 7.6,
    overview:
      "Taking place after alien crafts land around the world, an expert linguist is recruited by the military to determine whether they come in peace.",
    posterUrl: `${TMDB_IMG_BASE}/w500/x2FJsf1ElAgr63Y3PNPtJrcmpoe.jpg`,
    backdropUrl: null,
    imdbId: "tt2543164",
    runtime: 116,
    genres: ["Drama", "Science Fiction", "Mystery"],
    tagline: "Why are they here?",
  },
  {
    id: 120467,
    title: "The Grand Budapest Hotel",
    year: 2014,
    rating: 8.1,
    overview:
      "The adventures of Gustave H, a legendary concierge at a famous European hotel, and Zero Moustafa, the lobby boy who becomes his trusted friend.",
    posterUrl: `${TMDB_IMG_BASE}/w500/eWdyYQreja6JGCzqHWXpWHDrrPo.jpg`,
    backdropUrl: null,
    imdbId: "tt2278388",
    runtime: 100,
    genres: ["Comedy", "Drama"],
    tagline: "A perfect holiday without leaving home.",
  },
  {
    id: 76341,
    title: "Mad Max: Fury Road",
    year: 2015,
    rating: 7.6,
    overview:
      "An apocalyptic story set in the furthest reaches of our planet, in a stark desert landscape where humanity is broken.",
    posterUrl: `${TMDB_IMG_BASE}/w500/8tZYtuWezp8JbcsvHYO0O46tFbo.jpg`,
    backdropUrl: null,
    imdbId: "tt1392190",
    runtime: 120,
    genres: ["Action", "Adventure", "Science Fiction"],
    tagline: "What a lovely day.",
  },
];

export function getTmdbApiKey(): string {
  try {
    const stored = globalThis.localStorage?.getItem(STORAGE_TMDB_KEY)?.trim();
    if (stored) return stored;
  } catch {
    // Ignore storage errors
  }
  const builtIn =
    typeof __TMDB_API_KEY__ !== "undefined" ? __TMDB_API_KEY__.trim() : "";
  return builtIn || FAKE_KEY;
}

export function saveTmdbApiKey(apiKey: string): void {
  try {
    const trimmed = apiKey.trim();
    if (trimmed) globalThis.localStorage?.setItem(STORAGE_TMDB_KEY, trimmed);
    else globalThis.localStorage?.removeItem(STORAGE_TMDB_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function isFakeTmdbKey(apiKey = getTmdbApiKey()): boolean {
  const key = apiKey.trim();
  return !key || key === FAKE_KEY || key.toUpperCase().startsWith("FAKE");
}

function isBearerToken(apiKey: string): boolean {
  return apiKey.includes(".") || apiKey.length > 64;
}

type TmdbMovieRaw = {
  id: number;
  title?: string;
  release_date?: string;
  vote_average?: number;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  runtime?: number | null;
  tagline?: string;
  imdb_id?: string | null;
  external_ids?: { imdb_id?: string | null };
  genres?: Array<{ id: number; name: string }>;
};

type TmdbListRaw = {
  page: number;
  total_pages: number;
  results: TmdbMovieRaw[];
};

function parseYear(releaseDate?: string): number | null {
  if (!releaseDate) return null;
  const year = Number.parseInt(releaseDate.slice(0, 4), 10);
  return Number.isFinite(year) ? year : null;
}

function mapMovie(raw: TmdbMovieRaw): CatalogueMovie {
  return {
    id: raw.id,
    title: raw.title || "Untitled",
    year: parseYear(raw.release_date),
    rating: Math.round((raw.vote_average ?? 0) * 10) / 10,
    overview: raw.overview || "",
    posterUrl: raw.poster_path
      ? `${TMDB_IMG_BASE}/w500${raw.poster_path}`
      : null,
    backdropUrl: raw.backdrop_path
      ? `${TMDB_IMG_BASE}/w1280${raw.backdrop_path}`
      : null,
    imdbId: raw.imdb_id ?? raw.external_ids?.imdb_id ?? null,
  };
}

async function fetchTmdb<T>(
  path: string,
  params: Record<string, string>,
  options: TmdbOptions,
): Promise<T> {
  const apiKey = (options.apiKey ?? getTmdbApiKey()).trim();
  const url = new URL(`${TMDB_API_BASE}${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const headers: Record<string, string> = { accept: "application/json" };
  if (isBearerToken(apiKey)) {
    headers.authorization = `Bearer ${apiKey}`;
  } else {
    url.searchParams.set("api_key", apiKey);
  }

  const doFetch = options.fetchFn ?? fetch;
  const res = await doFetch(url.toString(), { headers });
  if (!res.ok) {
    throw new Error(`TMDB request failed (${res.status} ${res.statusText})`);
  }
  return (await res.json()) as T;
}

export async function getCatalogueMovies(
  category: CatalogueCategory,
  page = 1,
  options: TmdbOptions = {},
): Promise<CataloguePage> {
  const apiKey = options.apiKey ?? getTmdbApiKey();
  if (isFakeTmdbKey(apiKey)) {
    const list = [...MOCK_MOVIES];
    if (category === "top_rated") {
      list.sort((a, b) => b.rating - a.rating);
    } else if (category === "popular") {
      list.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
    }
    return { page: 1, totalPages: 1, results: list, isMock: true };
  }

  const endpoint =
    category === "trending"
      ? "/trending/movie/week"
      : category === "popular"
        ? "/movie/popular"
        : "/movie/top_rated";

  const data = await fetchTmdb<TmdbListRaw>(
    endpoint,
    { page: String(page) },
    options,
  );
  return {
    page: data.page,
    totalPages: data.total_pages,
    results: data.results.map(mapMovie),
    isMock: false,
  };
}

export async function searchMovies(
  query: string,
  page = 1,
  options: TmdbOptions = {},
): Promise<CataloguePage> {
  const trimmed = query.trim();
  if (!trimmed) return getCatalogueMovies("trending", 1, options);

  const apiKey = options.apiKey ?? getTmdbApiKey();
  if (isFakeTmdbKey(apiKey)) {
    const q = trimmed.toLowerCase();
    const results = MOCK_MOVIES.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.genres.some((g) => g.toLowerCase().includes(q)) ||
        (m.imdbId?.toLowerCase().includes(q) ?? false),
    );
    return { page: 1, totalPages: 1, results, isMock: true };
  }

  const data = await fetchTmdb<TmdbListRaw>(
    "/search/movie",
    { query: trimmed, page: String(page) },
    options,
  );
  return {
    page: data.page,
    totalPages: data.total_pages,
    results: data.results.map(mapMovie),
    isMock: false,
  };
}

export async function getMovieDetails(
  tmdbId: number,
  options: TmdbOptions = {},
): Promise<CatalogueMovieDetail> {
  const apiKey = options.apiKey ?? getTmdbApiKey();
  if (isFakeTmdbKey(apiKey)) {
    const found = MOCK_MOVIES.find((m) => m.id === tmdbId);
    if (!found) throw new Error(`Movie ${tmdbId} not found in mock catalogue`);
    return found;
  }

  const raw = await fetchTmdb<TmdbMovieRaw>(
    `/movie/${tmdbId}`,
    { append_to_response: "external_ids" },
    options,
  );
  return {
    ...mapMovie(raw),
    runtime: raw.runtime ?? null,
    genres: (raw.genres ?? []).map((g) => g.name),
    tagline: raw.tagline ?? "",
  };
}
