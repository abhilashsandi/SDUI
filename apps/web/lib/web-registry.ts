import { registry } from '@sdui/renderer-web';

// The demo CDN is a placeholder. Serve its known sample assets with the app.
const sampleImages = new Map([
  ['https://cdn.example.com/offers/coffee.png', '/media/coffee.jpg'],
  ['https://cdn.example.com/offers/books.png', '/media/books.jpg'],
  ['https://cdn.example.com/gallery.png', '/media/coffee.jpg'],
]);

export const sampleImageUrls = [...sampleImages.keys()];

export const webRegistry: typeof registry = {
  ...registry,
  Image: (context) => registry.Image({
    ...context,
    props: { ...context.props, url: sampleImages.get(context.props.url) ?? context.props.url },
  }),
  OfferCardV2: (context) => {
    const { imageUrl } = context.props;
    const localUrl = imageUrl && sampleImages.get(imageUrl);
    return localUrl
      ? registry.OfferCardV2({ ...context, props: { ...context.props, imageUrl: localUrl } })
      : registry.OfferCardV2(context);
  },
};
