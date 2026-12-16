<template>
	<div class="readinglists-nav-bar">
		<create-collection-dialog
			v-if="showCreateCollection"
			@update:open="onUpdateOpen"
			@success="routeToNewCollection"
		>
		</create-collection-dialog>

		<cdx-dialog
			v-model:open="showRenameDialog"
			:title="renameCollectionLabel"
			:primary-action="renamePrimaryAction"
			:default-action="cancelAction"
			@primary="submitRename"
			@default="showRenameDialog = false">
			<cdx-text-input
				v-model="renameValue"
				class="readinglists-rename-input"
				:aria-label="renameCollectionLabel">
			</cdx-text-input>
		</cdx-dialog>

		<cdx-dialog
			v-model:open="showDeleteDialog"
			:title="deleteCollectionLabel"
			:primary-action="deletePrimaryAction"
			:default-action="cancelAction"
			@primary="submitDelete"
			@default="showDeleteDialog = false">
		</cdx-dialog>

		<ul class="readinglists-nav-bar-links">
			<li>
				<router-link
					class="readinglists-special-nav-link cdx-button cdx-button--fake-button cdx-button--fake-button--enabled cdx-button--weight-quiet"
					active-class="cdx-button--is-active"
					:to="allItemsTo">
					{{ allItemsText }}
				</router-link>
			</li>
			<li>
				<cdx-menu-button
					v-if="showDropdown"
					v-model:selected="selectedCollection"
					action="progressive"
					weight="quiet"
					:menu-items="collections"
					:menu-config="menuConfig"
					@click="maybeGetCollections">
					{{ collectionsText }}
					<cdx-icon size="medium" :icon="cdxIconExpand"></cdx-icon>
					<template #menu-item="{ menuItem }">
						<router-link
							v-if="menuItem.url"
							class="cdx-menu-item__content"
							:to="menuItem.url">
							<span class="cdx-menu-item__text"><bdi>{{ menuItem.label }}</bdi></span>
						</router-link>
						<span
							v-else
							class="cdx-menu-item__content"
							@click="createCollection">
							<cdx-icon
								v-if="menuItem.icon"
								:icon="menuItem.icon"
								class="cdx-menu-item__icon"></cdx-icon>
							<span class="cdx-menu-item__text"><bdi>{{ menuItem.label }}</bdi></span>
						</span>
					</template>
				</cdx-menu-button>
				<router-link
					v-else
					class="readinglists-special-nav-link cdx-button cdx-button--fake-button cdx-button--fake-button--enabled cdx-button--weight-quiet"
					active-class="cdx-button--is-active"
					:to="collectionsUrl">
					{{ collectionsText }}
				</router-link>
			</li>
		</ul>

		<div
			v-if="isCustomList || isCollections"
			class="readinglists-nav-bar-settings">
			<!-- Vector 2022 has the create action in its collections menu;
				other skins get an equivalent icon-only entry here. -->
			<cdx-button
				v-if="isCollections && !showDropdown"
				class="readinglists-nav-bar-create-button"
				weight="quiet"
				:aria-label="createCollectionLabel"
				:title="createCollectionLabel"
				@click="createCollection">
				<cdx-icon :icon="cdxIconAdd" size="medium"></cdx-icon>
			</cdx-button>
			<cdx-button
				v-if="isCustomList"
				ref="settingsButton"
				class="readinglists-nav-bar-settings-button"
				weight="quiet"
				:aria-label="collectionSettingsLabel"
				aria-haspopup="true"
				aria-controls="readinglists-collection-settings-actions"
				:aria-expanded="showCollectionSettings"
				@click="toggleCollectionSettings">
				<cdx-icon :icon="cdxIconSettings" size="large"></cdx-icon>
			</cdx-button>
			<cdx-popover
				v-if="showCollectionSettings"
				class="readinglists-collection-settings-popover"
				open
				:anchor="settingsButton"
				placement="bottom-end"
				:hide-arrow="true"
				@update:open="onCollectionSettingsOpen">
				<div
					id="readinglists-collection-settings-actions"
					class="readinglists-collection-settings-actions">
					<cdx-button weight="quiet" @click="renameCollection">
						{{ renameCollectionLabel }}
					</cdx-button>
					<cdx-button
						weight="quiet"
						action="destructive"
						@click="deleteCollection">
						{{ deleteCollectionLabel }}
					</cdx-button>
				</div>
			</cdx-popover>
		</div>
	</div>
</template>

<script>
const { ref, computed, watch, onUpdated, onMounted } = require( 'vue' );
const { RouterLink, useRouter, useRoute } = require( 'vue-router' );
const { CreateCollectionDialog, getCollectionUrl } = require( 'ext.readingLists.common' );
const {
	CdxButton, CdxDialog, CdxIcon, CdxMenuButton, CdxPopover, CdxTextInput
} = require( '../../../codex.js' );
const { cdxIconAdd, cdxIconExpand, cdxIconSettings } = require( '../../../icons.json' );

const api = require( 'ext.readingLists.api' );

// how many collections to initially load, as well as how many to show at once
const collectionsPageSize = 8;

// string to be appended to URL on the mobile collections view - same for all languages
const collectionsPath = '/collections';

// codex menu item to be inserted in both default state and when list is populated
const createCollectionEntry = {
	label: mw.msg( 'readinglists-customlists-create-collection' ),
	value: 0,
	icon: cdxIconAdd
};

// default entry, to also be used when the user has no collections
const noCollectionsEntry = {
	label: mw.msg( 'readinglists-customlists-no-collections' ),
	value: -1,
	disabled: true
};

// helper function to turn api respose into select dropdown entries
const makeListEntries = ( lists ) => (
	lists.map( ( list ) => ( {
		label: list.name,
		value: list.id,
		// T432633 - route via vue-router (see #menu-item slot in the template) rather than
		// an @update:selected handler, so the whole row stays a full-size click target.
		// Relative to the special page base, matching the router's routes (see allItemsTo below).
		url: getCollectionUrl( list.id, list.name, true )
	} ) )
);

const collectionSettingsLabel = mw.msg( 'readinglists-customlists-collection-settings' );
const renameCollectionLabel = mw.msg( 'readinglists-customlists-rename-collection' );
const deleteCollectionLabel = mw.msg( 'readinglists-customlists-delete-collection' );
const createCollectionLabel = mw.msg( 'readinglists-customlists-create-collection' );

// @vue/component
module.exports = exports = {
	components: {
		CdxButton,
		CdxDialog,
		CdxIcon,
		CdxMenuButton,
		CdxPopover,
		CdxTextInput,
		CreateCollectionDialog,
		RouterLink
	},
	props: {
		isCustomList: {
			type: Boolean,
			required: true
		},
		isCollections: {
			type: Boolean,
			default: false
		}
	},
	setup: ( props ) => {
		const router = useRouter();
		const route = useRoute();
		const showDropdown = ref( mw.config.get( 'skin' ) === 'vector-2022' );

		// Router target (relative to the special page base) for the all-items
		// view, derived from the canonical URL so it matches the router's routes.
		const allItemsTo = getCollectionUrl( undefined, undefined, true );
		const allItemsText = mw.msg( 'readinglists-customlists-allitems' );
		const collectionsUrl = allItemsTo.concat( collectionsPath );
		const collectionsText = mw.msg( 'readinglists-customlists-collections' );
		const menuConfig = { visibleItemLimit: collectionsPageSize };

		const collections = ref( [] );
		const selectedCollection = ref( null );
		const collectionsNext = ref( null );

		const showCreateCollection = ref( false );
		const showCollectionSettings = ref( false );
		const settingsButton = ref( null );

		const toggleCollectionSettings = () => {
			showCollectionSettings.value = !showCollectionSettings.value;
		};

		const onCollectionSettingsOpen = ( value ) => {
			showCollectionSettings.value = value;
		};

		watch( () => props.isCustomList, ( customList ) => {
			if ( ! customList ) {
				showCollectionSettings.value = false;
			}
		} );

		const createCollection = () => {
			showCreateCollection.value = true;
		};

		const onUpdateOpen = ( value ) => {
			showCreateCollection.value = value;
		};

		const maybeGetCollections = async () => {
			// if the list of collections has already been updated, no need to make another api call
			if ( collections.value.length > 0 ) {
				return;
			}

			try {
				const lists = await api.getListsAll();
				collections.value = [
					// put create collections CTA in first position
					createCollectionEntry
				].concat(
					lists.length ? makeListEntries( lists ) :
						[ noCollectionsEntry ]
				);
			} catch ( err ) {
				// T434119 - unclear what we should do in this case besides fail silently
			}
		};

		const routeToNewCollection = ( id, name ) => {
			const collectionUrl = getCollectionUrl( id, name, true );
			router.push( collectionUrl );
			showCreateCollection.value = false;
			collections.value = [];
			collectionsNext.value = null;
		};

		// Dialog actions reuse the core save/cancel/delete messages (declared in
		// the module's "messages" list) so no new localisation keys are needed.
		const cancelAction = computed( () => ( { label: mw.msg( 'cancel' ) } ) );
		const renamePrimaryAction = computed( () => ( {
			label: mw.msg( 'upload-dialog-button-save' ),
			actionType: 'progressive'
		} ) );
		const deletePrimaryAction = computed( () => ( {
			label: mw.msg( 'delete' ),
			actionType: 'destructive'
		} ) );

		const showRenameDialog = ref( false );
		const renameValue = ref( '' );
		const showDeleteDialog = ref( false );

		const renameCollection = () => {
			showCollectionSettings.value = false;
			renameValue.value = route.params.title || '';
			showRenameDialog.value = true;
		};

		const submitRename = async () => {
			const name = renameValue.value.trim();
			if ( ! name ) {
				return;
			}

			try {
				const lists = await api.getListsAll();
				const list = lists.find( ( l ) => String( l.id ) === String( route.params.listId ) );
				if ( ! list ) {
					return;
				}

				if ( name !== list.name ) {
					await api.updateList( list.id, name, list.description );
					router.replace( getCollectionUrl( list.id, name, true ) );
				}
				showRenameDialog.value = false;
			} catch ( err ) {
				mw.notify( String( err ), { type: 'error' } );
			}
		};

		const deleteCollection = () => {
			showCollectionSettings.value = false;
			showDeleteDialog.value = true;
		};

		const submitDelete = async () => {
			try {
				await api.deleteList( route.params.listId );
				showDeleteDialog.value = false;
				router.push( getCollectionUrl( undefined, undefined, true ) );
			} catch ( err ) {
				mw.notify( String( err ), { type: 'error' } );
			}
		};

		// Populate on startup if desktop detected
		onUpdated( () => {
			if ( showDropdown.value ) {
				maybeGetCollections();
			}
		} );

		onMounted( () => {
			if ( showDropdown.value ) {
				maybeGetCollections();
			}
		} );

		return {
			showDropdown,
			routeToNewCollection,
			onUpdateOpen,
			showCreateCollection,
			createCollection,
			createCollectionLabel,
			cdxIconAdd,
			cdxIconExpand,
			allItemsTo,
			allItemsText,
			collectionsUrl,
			collectionsText,
			menuConfig,
			collections,
			selectedCollection,
			maybeGetCollections,
			cdxIconSettings,
			collectionSettingsLabel,
			renameCollectionLabel,
			deleteCollectionLabel,
			showCollectionSettings,
			settingsButton,
			toggleCollectionSettings,
			onCollectionSettingsOpen,
			renameCollection,
			deleteCollection,
			cancelAction,
			renamePrimaryAction,
			deletePrimaryAction,
			showRenameDialog,
			renameValue,
			submitRename,
			showDeleteDialog,
			submitDelete
		};
	}
};
</script>

<style lang="less">
@import 'mediawiki.skin.variables.less';

.readinglists-nav-bar {
	margin-bottom: @spacing-100;
	display: flex;
	gap: @spacing-50;
	align-items: center;
	justify-content: space-between;

	&-links {
		margin: 0;
		// Cancels the inline padding of the first button-like link so its
		// label still lines up with the content below the navigation bar.
		margin-inline-start: -( @spacing-75 );
		display: flex;
		gap: @spacing-50;
		align-items: center;
		// Needed to override content styles in Minerva
		/* stylelint-disable-next-line declaration-no-important */
		list-style: none !important;

		li {
			margin: 0;
		}
	}

	a.readinglists-special-nav-link {
		// The Codex fake-button classes already supply the button box model,
		// hover and active states; only the tab-like typography differs.
		font-weight: @font-weight-normal;
		text-decoration: none;

		@media ( any-pointer: coarse ) {
			min-height: @min-size-interactive-touch;
		}

		// Keep visited links from picking up the browser default colour.
		&:visited,
		&:visited:hover {
			color: @color-neutral;
		}

		// Codex's "is-active" state only paints the background; the current
		// view still needs its own text weight and colour to read as current.
		&.cdx-button--is-active {
			color: @color-base;
			font-weight: @font-weight-bold;

			&:visited,
			&:visited:hover {
				color: @color-base;
			}
		}
	}

	ul {
		padding-left: 0;
		padding-inline: 0;
	}
}

.readinglists-nav-bar-settings {
	display: flex;
	align-items: center;
	gap: @spacing-50;
}

.readinglists-collection-settings-popover.cdx-popover {
	padding: 0 0 @spacing-75 0;
	width: @size-1200;
}

.readinglists-nav-bar-settings-button.cdx-button,
.readinglists-nav-bar-create-button.cdx-button {
	@media ( any-pointer: coarse ) {
		min-width: @min-size-interactive-touch;
		min-height: @min-size-interactive-touch;
	}
}

.readinglists-collection-settings-actions .cdx-button {
	width: 100%;
	justify-content: flex-start;
	padding: @spacing-50 @spacing-75;
	font-weight: @font-weight-normal;
}

.readinglists-rename-input {
	margin: @spacing-100 0;
}

</style>
