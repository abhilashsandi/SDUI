import { ScreenPage } from '../../../components/screen-page';

export default async function Page({ params }: { params: Promise<{ offerId: string }> }) {
  const { offerId } = await params;
  return <ScreenPage route="offerDetail" params={{ offerId }} />;
}
