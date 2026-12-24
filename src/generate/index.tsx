import { Layout } from "../components/Layout";
import { GenerateView } from "./GenerateView";
import { useGenerateViewModel } from "./useGenerateViewModel";

export function PayloadGenerator() {
  const viewModel = useGenerateViewModel();

  return (
    <Layout
      title="Exchange Payload Generator"
      description='Generate a Swap or Sell payload and its signature from JSON, like "exchange-tool generate". For the same input, the payload is the one the CLI writes.'
      privacyNote="The payload and the private key are never sent anywhere, logged, stored or put in the URL."
    >
      <GenerateView {...viewModel} />
    </Layout>
  );
}
