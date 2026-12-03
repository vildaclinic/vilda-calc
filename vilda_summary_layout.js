/* Shared form geometry for the summary and inline chart. Only the right card
 * is constrained; the form and the separate comparison keep their own flow. */
(function (w) {
  'use strict';
  if (!w || w.VildaSummaryLayout) return;
  var d = w.document;

  function createFormGeometry(form, fieldset, doctor) {
    var collapsedHeight = 0, lastWidth = 0, lastMinimum = 0;
    function twoColumns() {
      if (!form || !fieldset || !doctor || !form.getClientRects().length) return false;
      var columns = w.getComputedStyle(form).gridTemplateColumns.trim().split(/\s+/);
      var left = fieldset.getBoundingClientRect(), right = doctor.getBoundingClientRect();
      return columns.length === 2 && left.width > 0 && right.width > 0
        && right.left >= left.right - 1 && right.top < left.bottom;
    }
    function collapsedBounds() {
      var bounds = fieldset.getBoundingClientRect();
      var minimum = parseFloat(w.getComputedStyle(fieldset).minHeight) || 0;
      var puberty = d.getElementById('tannerStageWrap');
      var expanded = puberty && puberty.getClientRects().length
        && w.getComputedStyle(puberty).display !== 'none';
      if (!expanded) {
        collapsedHeight = bounds.height;
        lastWidth = bounds.width;
        lastMinimum = minimum;
      } else if (!collapsedHeight || Math.abs(bounds.width - lastWidth) > 1 || Math.abs(minimum - lastMinimum) > 1) {
        var styles = w.getComputedStyle(puberty);
        var removed = puberty.getBoundingClientRect().height
          + (parseFloat(styles.marginTop) || 0) + (parseFloat(styles.marginBottom) || 0);
        var before = puberty.previousElementSibling, after = puberty.nextElementSibling;
        while (before && !before.getClientRects().length) before = before.previousElementSibling;
        while (after && !after.getClientRects().length) after = after.nextElementSibling;
        if (before && after) {
          // The normal collapsed gap between neighbours survives hiding Tanner.
          var bottomMargin = parseFloat(w.getComputedStyle(before).marginBottom) || 0;
          var topMargin = parseFloat(w.getComputedStyle(after).marginTop) || 0;
          var remainingGap = Math.max(0, bottomMargin, topMargin) + Math.min(0, bottomMargin, topMargin);
          removed = after.getBoundingClientRect().top - before.getBoundingClientRect().bottom - remainingGap;
        }
        // A viewport minimum may grow or shrink while Tanner remains open.
        // Keep the collapsed target, including that floor, without measuring
        // the overall grid or changing any field's natural height.
        collapsedHeight = Math.max(minimum, bounds.height - removed);
        lastWidth = bounds.width;
        lastMinimum = minimum;
      }
      return { top: bounds.top, height: collapsedHeight };
    }
    function availableHeight(target, trailing, minimum) {
      var bounds = collapsedBounds();
      // The status strip can move the card down without changing the form.
      var offset = Math.max(0, target.getBoundingClientRect().top - bounds.top);
      return Math.max(minimum || 0, Math.round(bounds.height - offset - (trailing || 0)));
    }
    return Object.freeze({
      twoColumns: twoColumns, availableHeight: availableHeight,
      reset: function () { collapsedHeight = 0; lastWidth = 0; lastMinimum = 0; }
    });
  }

  var card, content, hint, geometry, frame = 0, started = false;
  function setSize(element, name, value) {
    if (element.style.getPropertyValue(name) !== value) element.style.setProperty(name, value);
  }
  function removeSize(element, name) {
    if (element.style.getPropertyValue(name)) element.style.removeProperty(name);
  }
  function setClass(element, name, enabled) {
    if (element.classList.contains(name) !== enabled) element.classList.toggle(name, enabled);
  }
  function setAttribute(element, name, value) {
    if (element.getAttribute(name) === value) return;
    if (value === null) element.removeAttribute(name);
    else element.setAttribute(name, value);
  }
  function setHidden(element, hidden) {
    if (element.hidden !== hidden) element.hidden = hidden;
  }
  function scrollCue() {
    if (!hint || hint.hidden) return;
    // Keep its space at the end of a scroll, so the final rows do not jump.
    var atEnd = content.scrollHeight - content.clientHeight - content.scrollTop <= 4;
    setClass(hint, 'vilda-summary-scroll-hint-at-end', atEnd);
  }
  function clearOverflow() {
    setHidden(hint, true);
    setAttribute(content, 'tabindex', null);
    if (content.getAttribute('role') === 'region') {
      setAttribute(content, 'role', null);
      setAttribute(content, 'aria-label', null);
    }
  }
  function release() {
    // Native Reminders observes this card's style/class. Even removing an
    // absent class creates a mutation, so an unchanged layout must write none.
    setClass(card, 'vilda-summary-height-matched', false);
    removeSize(card, '--vilda-summary-card-height');
    removeSize(content, '--vilda-summary-content-height');
    clearOverflow();
  }
  // P-GABINET-OTWARCIE-KARTY: inside a synchronous result restoration
  // (VildaHtml.withResultRefreshBatch) each summary render and tab update asked
  // for this measurement, and each one forced a layout of the half-restored
  // form. Measure once, after the restored cards are presented. Outside a
  // restoration (edits, resize, tab choice) the measurement stays immediate.
  function refresh() {
    var html = w.VildaHtml;
    if (!html || typeof html.refreshResult !== 'function') return refreshNow();
    var immediate = true;
    html.refreshResult('summary-layout', function () {
      if (immediate) return refreshNow();
      // Deferred to the end of a restoration: a failed measurement must not
      // turn the completed restoration into an error.
      try { refreshNow(); } catch (error) {
        try { if (typeof w.vildaLogSwallowedCatch === 'function') w.vildaLogSwallowedCatch('vilda_summary_layout.js', error, { helper: 'refresh' }); } catch (_) {}
      }
    });
    immediate = false;
  }
  function refreshNow() {
    if (!started) return;
    // A hidden shell pane has no layout. Keep its last measured geometry so
    // showing it cannot expand the form before the shell restores scrolling.
    // A detached card still releases its constraints below.
    if (w.frameElement && w.frameElement.hidden && card.isConnected) return;
    if (!card.getClientRects().length || !geometry.twoColumns()) {
      release();
      return;
    }
    var height = geometry.availableHeight(card);
    if (!height) { release(); return; }
    setSize(card, '--vilda-summary-card-height', height + 'px');
    setClass(card, 'vilda-summary-height-matched', true);
    if (content.hidden) { clearOverflow(); return; }

    var style = w.getComputedStyle(card);
    var trailing = (parseFloat(style.paddingBottom) || 0) + (parseFloat(style.borderBottomWidth) || 0);
    var available = Math.max(0, Math.floor(card.getBoundingClientRect().top + height - trailing - content.getBoundingClientRect().top));
    // Compare the full content with the available space before writing its
    // final constraint. Temporarily expanding it on every refresh would emit
    // style mutations and could clamp the user's scroll position twice.
    if (content.scrollHeight <= available + 1) {
      setSize(content, '--vilda-summary-content-height', available + 'px');
      clearOverflow();
      return;
    }

    setHidden(hint, false);
    setSize(hint, '--vilda-summary-hint-bottom', trailing + 'px');
    var hintStyle = w.getComputedStyle(hint);
    var cueHeight = hint.getBoundingClientRect().height + (parseFloat(hintStyle.marginTop) || 0);
    setSize(content, '--vilda-summary-content-height', Math.max(0, available - cueHeight) + 'px');
    setAttribute(content, 'tabindex', '0');
    if (content.getAttribute('role') !== 'tabpanel') {
      setAttribute(content, 'role', 'region');
      setAttribute(content, 'aria-label', 'Podsumowanie wyników');
    }
    scrollCue();
  }
  function schedule() {
    if (!frame) frame = w.requestAnimationFrame(function () { frame = 0; refresh(); });
  }
  function start() {
    if (started) return;
    var form = d.getElementById('calcForm');
    var fieldset = d.querySelector('#userSection fieldset.user-card');
    var doctor = d.getElementById('doctorSection');
    card = d.getElementById('currentSummaryCard');
    content = d.getElementById('currentSummaryContent');
    if (!form || !fieldset || !doctor || !card || !content) return;
    started = true;
    geometry = createFormGeometry(form, fieldset, doctor);
    hint = d.createElement('div');
    hint.id = 'vildaSummaryScrollHint';
    hint.className = 'vilda-summary-scroll-hint';
    hint.textContent = 'Przewiń, aby zobaczyć dalsze wyniki ↓';
    hint.setAttribute('aria-hidden', 'true');
    hint.hidden = true;
    card.appendChild(hint);
    content.addEventListener('scroll', scrollCue, { passive: true });
    content.addEventListener('toggle', schedule, true);
    d.addEventListener('vilda:professional-summary-updated', refresh);
    d.addEventListener('vilda:summary-chart-state', refresh);
    w.addEventListener('resize', schedule);
    w.addEventListener('pageshow', refresh);
    if (typeof w.ResizeObserver === 'function') {
      var resize = new w.ResizeObserver(schedule);
      resize.observe(fieldset);
      resize.observe(card);
      var strip = d.getElementById('vildaStatusSide');
      if (strip) resize.observe(strip);
    }
    if (typeof w.MutationObserver === 'function') {
      // Content updates and visibility changes are coalesced. Never observe the
      // size properties written here, which would continually schedule layouts.
      var changes = new w.MutationObserver(schedule);
      changes.observe(content, { childList: true, subtree: true, characterData: true });
      var wrap = d.getElementById('currentSummaryWrap');
      if (wrap) changes.observe(wrap, { attributes: true, attributeFilter: ['style', 'hidden'] });
    }
    refresh();
  }
  w.VildaSummaryLayout = Object.freeze({ createFormGeometry: createFormGeometry, refresh: refresh });
  if (d && d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start, { once: true });
  else if (d) start();
})(typeof window !== 'undefined' ? window : undefined);
