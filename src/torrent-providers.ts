export type TorrentProvider = {
  name: string;
  homepageURI: string;
  searchURI: string;
};

export const torrentProviders: TorrentProvider[] = [
  {
    name: "YTS",
    homepageURI: "https://yts.pw",
    searchURI: "https://yts.pw/browse-movies/{query}/all/all/0/latest/0/all",
  },
  {
    name: "EZTV",
    homepageURI: "https://eztvx.to",
    searchURI: "https://eztvx.to/search/?q1={query}",
  },
  {
    name: "RARBG",
    homepageURI: "https://therarbg.to",
    searchURI: "https://therarbg.to/get-posts/keywords:{query}/",
  },
  {
    name: "1337X",
    homepageURI: "https://1337x.to",
    searchURI: "https://1337x.to/search/{query}/1/",
  },
  {
    name: "The Pirate Bay",
    homepageURI: "https://thepiratebay.org",
    searchURI: "https://thepiratebay.org/search.php?q={query}",
  },
  {
    name: "KickassTorrents",
    homepageURI: "https://katcr.to",
    searchURI: "https://katcr.to/search/{query}/",
  },
];
