// 蓝点挂在 <li id="ca-bookmark"> 上（与 mediawiki.org 的 Vector 2022 一致），不是里面的 <a>
const BOOKMARK_WRAPPER_SELECTOR = '#page-actions-bookmark, #ca-bookmark';
const STORAGE_KEY_IMPRESSION = 'we-reading-list-cta-pulsating-dot-impression';
const { ReadingListsMinervaCTAShowDot } = require( './config.json' );

/**
 * @param {HTMLElement} bookmarkWrapper
 */
function setUpPulsatingDot( bookmarkWrapper ) {
	// 伪元素是绝对定位，宿主必须是定位元素，否则蓝点会跑到最近的定位祖先上
	if ( getComputedStyle( bookmarkWrapper ).position === 'static' ) {
		bookmarkWrapper.style.position = 'relative';
	}
	// 蓝点会溢出宿主下沿，宿主自身不能裁剪
	if ( getComputedStyle( bookmarkWrapper ).overflow !== 'visible' ) {
		bookmarkWrapper.style.overflow = 'visible';
	}
	bookmarkWrapper.classList.add( 'mw-pulsating-dot' );
	bookmarkWrapper.addEventListener( 'click', () => {
		// Set expiry to ~3 months since we intend to show the dot for 2.
		mw.storage.set( STORAGE_KEY_IMPRESSION, '1', 60 * 60 * 24 * 90 );
		bookmarkWrapper.classList.remove( 'mw-pulsating-dot' );
	}, { once: true } );
}

function initializePulsatingDot() {
	const bookmarkWrapper = document.querySelector( BOOKMARK_WRAPPER_SELECTOR );

	if (
		ReadingListsMinervaCTAShowDot &&
		mw.storage.get( STORAGE_KEY_IMPRESSION ) !== '1' &&
		bookmarkWrapper instanceof HTMLElement
	) {
		return mw.loader.using( [ 'mediawiki.pulsatingdot' ] )
			.then( () => {
				setUpPulsatingDot( bookmarkWrapper );
			} )
			.catch( ( error ) => {
				mw.log( 'Error loading mediawiki.pulsatingdot module:', error );
			} );
	}

	return Promise.resolve();
}

module.exports = { initializePulsatingDot };
