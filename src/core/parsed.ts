export type Parsed<T> = { value: T; error?: undefined } | { value?: undefined; error: string };
