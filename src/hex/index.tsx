import { Layout } from "../components/Layout";
import { HexView } from "./HexView";
import { useHexViewModel } from "./useHexViewModel";

export function KeyHexConverter() {
  const viewModel = useHexViewModel();

  return (
    <Layout
      title="Key to Hex"
      description='Convert a PEM public or private key to hex, like "exchange-tool hex".'
      privacyNote="The key is never sent anywhere, logged, stored or put in the URL."
    >
      <HexView {...viewModel} />
    </Layout>
  );
}
