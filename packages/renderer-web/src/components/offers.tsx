import type { ComponentProps } from '@sdui/schema';
import type { RenderContext, RenderNode } from '../types.js';

function card({ props, uid, press }: RenderContext<ComponentProps<'OfferCardV2'>>) {
  const titleId = `${uid}-title`;
  return (
    <article className="sdui-card" aria-labelledby={titleId}>
      {/* The title names the offer, so the picture is decorative. */}
      {props.imageUrl && <img className="sdui-image sdui-image-wide" src={props.imageUrl} alt="" />}
      {props.badge && <span className="sdui-badge">{props.badge}</span>}
      <h3 id={titleId}>{props.title}</h3>
      {props.description && <p>{props.description}</p>}
      {props.expiresLabel && <p className="sdui-text-caption">{props.expiresLabel}</p>}
      <button
        type="button"
        className="sdui-button sdui-button-primary"
        aria-describedby={titleId}
        onClick={press}
      >
        {props.ctaLabel}
      </button>
    </article>
  );
}

export const OfferCard: RenderNode<ComponentProps<'OfferCard'>> = (context) => card(context);
export const OfferCardV2: RenderNode<ComponentProps<'OfferCardV2'>> = (context) => card(context);
