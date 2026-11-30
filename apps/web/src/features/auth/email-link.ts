export function emailLinkRedirectUrl(origin: string) {
  return new URL('/auth/callback', origin).href;
}

/** A PKCE code can be consumed once, including when React re-runs an effect in development. */
export function createEmailLinkCompletion({
  href,
  clearUrl,
  exchangeCode,
}: {
  href: string;
  clearUrl: () => void;
  exchangeCode: (code: string) => Promise<void>;
}) {
  let completion: Promise<void> | undefined;

  return () => {
    completion ??= (async () => {
      const url = new URL(href);
      // Remove codes, provider errors and any fragment before loading the SDK or making a request.
      clearUrl();
      const codes = url.searchParams.getAll('code');
      const code = codes[0];
      const fragment = new URLSearchParams(url.hash.slice(1));
      const hasProviderError = [url.searchParams, fragment].some((params) =>
        ['error', 'error_code', 'error_description'].some((name) => params.has(name)),
      );
      if (hasProviderError || codes.length !== 1 || !code?.trim()) {
        throw new Error('Invalid sign-in callback');
      }
      await exchangeCode(code);
    })();
    return completion;
  };
}
