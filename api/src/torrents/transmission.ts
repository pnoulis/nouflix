if (!process.env.TRANSMISSION_HTTP_URI) {
  throw new Error(
    "Missing required environment variable TRANSMISSION_HTTP_URI",
  );
}
export const TRANSMISSION_HTTP_URI: string = process.env.TRANSMISSION_HTTP_URI;
