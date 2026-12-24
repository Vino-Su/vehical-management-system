/* ============================================
   字段说明问号提示（公共组件）
   页面引入 field-tip.css + field-tip.js，在字段标签后放置：
   <span class="field-tip" tabindex="0" role="img"
         aria-label="归属项目字段说明：指当前车辆资产所属的项目"
         data-tip="指当前车辆资产所属的项目">?</span>
   ============================================ */
(function () {
  if (window.FieldTip) return;

  var bubble = null;
  var current = null;

  function ensureBubble() {
    if (bubble && document.body.contains(bubble)) return bubble;
    bubble = document.createElement('div');
    bubble.className = 'field-tip-bubble';
    bubble.id = 'fieldTipBubble';
    bubble.setAttribute('role', 'tooltip');
    document.body.appendChild(bubble);
    return bubble;
  }

  function place() {
    if (!current || !bubble) return;
    if (!document.body.contains(current)) { hide(); return; }
    bubble.classList.remove('is-above');
    var rect = current.getBoundingClientRect();
    var width = bubble.offsetWidth;
    var height = bubble.offsetHeight;
    var left = Math.max(8, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 8));
    var top = rect.bottom + 8;
    var above = false;
    if (top + height > window.innerHeight - 8) {
      var aboveTop = rect.top - height - 8;
      if (aboveTop >= 8) {
        top = aboveTop;
        above = true;
      } else {
        top = Math.max(8, window.innerHeight - height - 8);
      }
    }
    bubble.style.left = left + 'px';
    bubble.style.top = top + 'px';
    bubble.style.setProperty('--arrow-x', (rect.left + rect.width / 2 - left) + 'px');
    bubble.classList.toggle('is-above', above);
  }

  function show(el) {
    ensureBubble();
    current = el;
    bubble.textContent = el.dataset.tip || '';
    bubble.classList.add('is-visible');
    place();
  }

  function hide() {
    if (bubble) bubble.classList.remove('is-visible');
    current = null;
  }

  function relocate() {
    if (!current) return;
    place();
  }

  function closestTip(target) {
    return target && target.closest ? target.closest('.field-tip') : null;
  }

  document.addEventListener('mouseover', function (event) {
    var el = closestTip(event.target);
    if (el) show(el);
  });
  document.addEventListener('mouseout', function (event) {
    var el = closestTip(event.target);
    if (el && el === current) hide();
  });
  document.addEventListener('focusin', function (event) {
    var el = closestTip(event.target);
    if (el) show(el);
  });
  document.addEventListener('focusout', function (event) {
    var el = closestTip(event.target);
    if (el && el === current) hide();
  });
  document.addEventListener('click', function (event) {
    var el = closestTip(event.target);
    if (!el) return;
    event.preventDefault();
    event.stopPropagation();
    el.focus();
  });
  window.addEventListener('scroll', relocate, true);
  window.addEventListener('resize', relocate);

  window.FieldTip = {
    show: show,
    hide: hide,
    refresh: relocate
  };
})();