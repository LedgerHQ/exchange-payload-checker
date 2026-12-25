import { Layout } from "../components/Layout";
import { SignView } from "./SignView";
import { useSignViewModel } from "./useSignViewModel";

export function ProviderSigner() {
  const viewModel = useSignViewModel();

  return (
    <Layout
      title="Provider Signer"
      description='Sign a provider name and public key with the Ledger test key, like "exchange-tool sign". Only an Exchange app built for tests accepts this signature.'
      privacyNote="The name and the public key are never sent anywhere, logged, stored or put in the URL."
    >
      <SignView {...viewModel} />
    </Layout>
  );
}
