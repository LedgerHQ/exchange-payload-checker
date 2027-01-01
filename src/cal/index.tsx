import { Layout } from "../components/Layout";
import { CalView } from "./CalView";
import { useCalViewModel } from "./useCalViewModel";

export function CalInfoGenerator() {
  const viewModel = useCalViewModel();

  return (
    <Layout
      title="CAL Info Generator"
      description='Generate the CAL entry of a test provider or coin, signed with the Ledger test key, like "exchange-tool cal". Only an Exchange app built for tests accepts this signature.'
      privacyNote="The values you enter are never sent anywhere, logged, stored or put in the URL."
    >
      <CalView {...viewModel} />
    </Layout>
  );
}
