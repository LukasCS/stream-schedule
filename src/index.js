import { registerBlockType } from '@wordpress/blocks';
import metadata from './block.json';
import Edit from './edit';
import './style.scss';
import './editor.scss';

// Dynamic block: the front end is made by render.php, so nothing is saved.
registerBlockType( metadata.name, {
	edit: Edit,
	save: () => null,
} );
