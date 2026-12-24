import { Layout } from "../components/Layout";
import { ReadView } from "./ReadView";
import { useReadViewModel } from "./useReadViewModel";

export function PayloadReader() {
  const viewModel = useReadViewModel();

  return (
    <Layout
      title="Exchange Payload Reader"
      description='Decode a Swap, Sell or Fund payload without a key or a signature, like "exchange-tool read". The result is the JSON the CLI prints.'
      privacyNote="The payload is never sent anywhere, logged, stored or put in the URL."
    >
      <ReadView {...viewModel} />
    </Layout>
  );
}
