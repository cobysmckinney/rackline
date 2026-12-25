<?php
/**
 * Plugin Name: Rackline
 * Plugin URI: https://github.com/cobysmckinney/rackline
 * Update URI: https://github.com/cobysmckinney/rackline
 * Description: Compare server plans and export regional cost estimates with [rackline].
 * Version: 1.0.0
 * Requires at least: 6.5
 * Requires PHP: 7.4
 * License: GPL-2.0-or-later
 * License URI: https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain: rackline
 */

namespace Rackline;

defined( 'ABSPATH' ) || exit;

/**
 * Allow a site-specific plugin to override rates without editing an update.
 * The catalog has no private fields. Only publish public data here.
 */
function shortcode( $attributes = array() ) {
	static $base_catalog = null;
	if ( null === $base_catalog ) {
		$path = __DIR__ . '/docs/catalog.json';
		$base_catalog = is_readable( $path ) ? json_decode( file_get_contents( $path ), true ) : false;
	}

	$attrs = shortcode_atts(
		array( 'region' => '', 'workload' => '', 'billing' => 'monthly' ),
		$attributes,
		'rackline'
	);

	$catalog = apply_filters( 'rackline_catalog', $base_catalog, $attrs );
	$json    = wp_json_encode( $catalog, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT );
	if ( ! is_array( $catalog ) || false === $json ) {
		return '<p>' . esc_html__( 'Plans are unavailable. Please check the Rackline catalog.', 'rackline' ) . '</p>';
	}

	// Only pages that render the shortcode load the local module.
	wp_enqueue_script_module(
		'rackline-picker',
		plugins_url( 'docs/picker.js', __FILE__ ),
		array(),
		'1.0.0'
	);

	return sprintf(
		'<rackline-picker data-catalog="%1$s" data-region="%2$s" data-workload="%3$s" data-billing="%4$s">%5$s</rackline-picker>',
		esc_attr( $json ),
		esc_attr( sanitize_key( $attrs['region'] ) ),
		esc_attr( sanitize_key( $attrs['workload'] ) ),
		esc_attr( 'annual' === $attrs['billing'] ? 'annual' : 'monthly' ),
		esc_html__( 'Enable JavaScript to compare these plans.', 'rackline' )
	);
}

add_shortcode( 'rackline', __NAMESPACE__ . '\shortcode' );
